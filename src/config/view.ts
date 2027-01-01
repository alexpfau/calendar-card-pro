/**
 * View resolution for Calendar Card Pro
 *
 * Resolves per-view configuration, column-only defaults and width fallback.
 */

import {
  DEFAULT_CONFIG,
  FOLDED_OPTIONS,
  WEEK_MARK_COLOR_OPTIONS,
  coercePixelLength,
  coercePixelLengthAgainst,
  mergeConfig,
  normalizeEntities,
  normalizeLengthOptions,
  normalizeNumericOptions,
  resolveToolbar,
  switcherOffers,
  toFontWeightCss,
  toValidCardHeight,
  toValidCardMaxHeight,
  toValidFontSize,
  toValidNumber,
  toValidPercentage,
  toValidRowHeight,
  validateFoldedLength,
  validatePastEventOpacity,
  validateWeekMarkColor,
} from './config';
import { HA_CARD_KEYS, UI } from './constants';
import * as Types from './types';
import { DRAWN_VIEWS, VIEWS } from './views';
import { addDays, getCalendarDayDiff, getLocalDateKey, nextNoon } from '../utils/dates';
import * as EntityColors from '../utils/entity-colors';
import {
  type GridBand,
  MINUTES_PER_DAY,
  NEXT_DAY_AT,
  isNextDayAt,
  nextDayMinute,
  resolveBand,
} from '../utils/grid-hours';
import * as Helpers from '../utils/helpers';
import * as Lanes from '../utils/lanes';
import * as Logger from '../utils/logger';
import { getTimeWindow, startDateShortcut } from '../utils/start-date';
import {
  getRequiredForecastTypes,
  markResolvedWeather,
  monthWeatherPosition,
  readsWeatherAsBefore,
  showsEventWeather,
  weatherEntityOf,
} from '../utils/weather-position';
import * as WideLine from '../utils/wide-line';
import * as Zone from '../utils/zone';

export { VIEWS };

//-----------------------------------------------------------------------------
// KEY CLASSIFICATION
//-----------------------------------------------------------------------------

/**
 * Every option that may appear inside the `column:` block.
 *
 * Every key here has a top-level counterpart. Column-only keys stay in
 * `COLUMN_ONLY_KEYS`, because applying them to `Types.Config` would create fields the
 * runtime type does not describe.
 */
export const COLUMN_OVERRIDE_KEYS = [
  // The one override that reaches the load. Every view draws a prefix of a single load as
  // long as the longest view the card can show, so switching still never refetches; see
  // `loadedDaysToShow`.
  'days_to_show',
  'show_empty_days',
  // Read beside `show_empty_days`, and inert whenever that resolves on, so each view has to
  // be able to answer it for itself: column and grid ship empty days on, list ships them off.
  'show_empty_today',
  'empty_day_text',
  // Paired with `empty_day_text` deliberately. `VIEW_SCOPE` gives both the identical
  // `{list, column}` scope, so a column user overriding the placeholder's text and not its
  // color was an accident of sequence rather than a decision — the text key was added here
  // and the color key, written at the same time for the same feature, was not.
  'empty_day_color',
  'split_multiday_events',
  // Render-side filters; neither changes the Home Assistant request or cache key.
  'show_past_events',
  'filter_duplicates',
  'duplicate_accent_color',
  // Each layout may draw lanes or not: List as columns, Columns as rows, Grid as slices. Month
  // draws none (`MONTH_IGNORED_SHARED_KEYS`).
  'lanes',
  // The day line through a day's items, which List and Columns draw on a card with to-do lists;
  // Grid ignores it (`VIEW_SCOPE`), and Month draws none (`MONTH_IGNORED_SHARED_KEYS`).
  'day_line',
  'vertical_line_width',
  'event_spacing',
  'event_gap',
  'day_spacing',
  'additional_card_spacing',
  'height',
  'max_height',
  // The whole card's, which every layout reads, Month included, so a card that switches layouts
  // can keep one height while each layout may still set its own.
  'card_height',
  'card_max_height',
  'today_indicator',
  'today_indicator_size',
  'today_indicator_color',
  'weekday_font_size',
  'day_font_size',
  'show_month',
  'month_font_size',
  // Each view sets them on its own, as the sizes above: a wall grid can enlarge today while the
  // list a phone falls back to does not.
  'today_date_scale',
  'today_date_font_weight',
  'past_date_scale',
  'past_date_font_weight',
  'past_date_opacity',
  'event_background_opacity',
  'past_event_opacity',
  'event_color',
  'event_font_size',
  'show_countdown',
  'show_countdown_allday',
  'countdown_exact_days',
  'countdown_max_days',
  'show_time_left',
  'show_progress_bar',
  'show_now_indicator',
  'now_color',
  'progress_bar_color',
  'progress_bar_height',
  'progress_bar_width',
  'event_icon_vertical_alignment',
  'show_time',
  'show_labels',
  // Each view sets it on its own: a list row is usually wide enough for the time beside the
  // title, and a column near the default `min_day_width` almost never is.
  'time_position',
  'show_single_allday_time',
  'show_multiday_allday_time',
  'allday_badge',
  'allday_badge_style',
  'allday_badge_color',
  'time_two_digit_hours',
  'show_end_time',
  'show_duration',
  'time_color',
  'time_font_size',
  'time_icon_size',
  'time_max_lines',
  'show_location',
  'show_location_allday',
  'remove_location_country',
  'location_color',
  'location_font_size',
  'location_icon_size',
  'location_max_lines',
  'show_description',
  'show_description_allday',
  'title_max_lines',
  'scroll_long_titles',
  'description_max_lines',
  'description_color',
  'description_font_size',
  'description_icon_size',
  'show_week_numbers',
  'show_current_week_number',
  'week_number_font_size',
  'week_number_color',
  'week_number_background_color',
  'day_separator_width',
  'day_separator_color',
  'week_separator_width',
  'week_separator_color',
  'month_separator_width',
  'month_separator_color',
  // The line between two lanes, in List and Columns; Grid's slices draw none
  // (`VIEW_SCOPE`), and Month no lanes at all.
  'lane_separator_width',
  'lane_separator_color',
] as const;

/**
 * Column-only options — the ones with no top-level counterpart.
 *
 * These live inside `column:` but do not override anything. Keeping them separate
 * preserves the invariant that every `COLUMN_OVERRIDE_KEYS` member is also a
 * `DEFAULT_CONFIG` key.
 */
export const COLUMN_ONLY_KEYS = [
  'day_header_gap',
  'day_header_separator_width',
  'day_header_separator_color',
  'min_day_width',
  'min_days_to_show',
  'min_days_fallback',
] as const;

/** Columns' own that only v8 writes, which no older card may wake ({@link ViewBlock.v8Keys}). */
export const COLUMN_V8_KEYS = ['arrange'] as const satisfies ReadonlyArray<
  keyof Types.ColumnOverrides
>;

/**
 * What every mode of Agenda reads from its blocks and no line for the whole card says, v8 alone
 * ({@link ViewBlock.v8Keys}): Grid and Month have a weekend's background of their own.
 */
export const AGENDA_KEYS = [
  'week_separator_label',
  'weekend_background_color',
] as const satisfies ReadonlyArray<keyof Types.AgendaOverrides>;

/**
 * Options a `time_grid:` block may override, each with a top-level counterpart.
 *
 * Column's list plus `multiday_banners`. The question both views ask is otherwise identical —
 * how much room does one day get — and they answer it in the same direction, away from the
 * list layout. Separators included: a grid still rules vertical lines between its day columns
 * and still has week and month boundaries. `multiday_banners` is the one difference: a column
 * has no all-day band for a timed event to move into, so `column:` must not accept it.
 *
 * 🚨 Spread, not filtered. A `.filter()` here would type as `ReadonlyArray<union>` rather
 * than a literal tuple, which quietly makes the partition assertion below tautological:
 * every key would read as classified while the filtered-out ones were dropped at runtime,
 * producing exactly the accepted-then-silently-ignored override the assertion exists to
 * prevent. The spread of a tuple is still a tuple.
 */
export const TIME_GRID_OVERRIDE_KEYS = [
  ...COLUMN_OVERRIDE_KEYS,
  'multiday_banners',
  // How narrow a day's slice may be. Columns' lanes are rows, which no width decides.
  'min_lane_width',
  'scroll',
] as const;

/** Grid-only options — the ones describing the time axis and responsive density. */
export const TIME_GRID_ONLY_KEYS = [
  'day_header_gap',
  'day_header_separator_width',
  'day_header_separator_color',
  'min_day_width',
  'min_days_to_show',
  'min_days_fallback',
  'start_time',
  'end_time',
  'next_day_at',
  'slot_minutes',
  'weekend_background_color',
  'today_background_color',
  'hour_height',
  'show_now_line',
  'max_simultaneous_events',
  'overlap_layout',
  'lane_headers',
  'allday_band_max_rows',
  'axis_width',
  'show_axis_labels',
  'axis_label_minutes',
  'hour_line_width',
  'hour_line_color',
  'allday_band_line_width',
  'allday_band_line_color',
] as const;

/**
 * Every option that may appear inside the `list:` block.
 *
 * The shared set plus the keys `VIEW_SCOPE` marks list-only. All but `event_order`,
 * `skip_first_events` and the three `month_separator_label` keys sat at the top level through v4
 * for a reason that stopped being true when column view arrived: as long as list was the only
 * view, the top level *was* the list block. They are
 * override keys rather than only-keys because each has a `Types.Config` counterpart —
 * `OnlyKeysWithCounterpart` rejects the other classification, which is the assertion
 * doing the deciding rather than this comment.
 *
 * 🚨 Spread, not filtered. The spread of a tuple is still a tuple, so the partition
 * assertions below stay literal; the `.filter()` hazard documented on
 * `TIME_GRID_OVERRIDE_KEYS` applies here too.
 */
export const LIST_OVERRIDE_KEYS = [
  ...COLUMN_OVERRIDE_KEYS,
  'compact_days_to_show',
  'compact_events_to_show',
  'compact_events_complete_days',
  'compact_card_height',
  'compact_card_max_height',
  'event_order',
  'skip_first_events',
  'scroll',
  'date_vertical_alignment',
  'today_indicator_position',
  'month_separator_label',
  'month_separator_label_color',
  'month_separator_label_font_size',
  // How narrow a lane's column may be, and what the list does once they no longer fit.
  'min_lane_width',
  'lanes_fallback',
] as const;

/**
 * List has no option without a top-level counterpart.
 *
 * Empty by construction rather than by omission: every list-only key is an override of
 * a card-level key, so classifying any of them here would fail
 * `_AssertListOnlyKeysHaveNoCounterpart`.
 */
export const LIST_ONLY_KEYS = [] as const;

/**
 * What `config/v8/runtime.ts` hands List in its block where it is drawn as another of Agenda's modes:
 * which one, and Summary's own options.
 */
export const LIST_SUMMARY_KEYS = ['mode', 'lines'] as const satisfies ReadonlyArray<
  keyof Types.SummaryBlock
>;

/**
 * What it hands List in its block beside that for Column List: the options of `agenda.column_list`
 * alone (`Types.ListBlock`). No card in an older shape writes them.
 */
export const COLUMN_LIST_KEYS = ['column_width'] as const satisfies ReadonlyArray<
  keyof Types.ListBlock
>;

/**
 * The shared options a month draws nothing for (`Types.MonthIgnoredSharedKeys`), each kept out of
 * it in `VIEW_SCOPE` too, which `tests/month-registry.test.ts` reconciles.
 *
 * - It sizes its whole card (`card_height`, `card_max_height`, and its narrow form's pair in its
 *   own block), so the events area's height and cap have nothing to size.
 * - It shows its six weeks whatever their events, so it has no day count and no empty-day
 *   placeholder, and its day list splits every multi-day event across its days, so neither the
 *   List splitter's switch nor the multi-day all-day time row decides anything.
 * - It rules its days with hairlines of its own and lists one day at a time, so the spacing and
 *   the rules between days, weeks and months have nothing to separate.
 * - It sets its dates at one scale on every day, with today's indicator drawn only as the tile,
 *   and its week numbers as plain text without a background.
 * - Its day list always puts each row's time beside its title (`MonthDay.monthRowsConfig`), and
 *   draws no clock beside a time.
 * - A day a few lines tall has no room to divide among lanes (`lanes`).
 * - It draws no day line through a day's items (`day_line`).
 * - It keeps the rest at their shipped values ({@link MONTH_PINNED}), whatever is written.
 */
export const MONTH_IGNORED_SHARED_KEYS = [
  'height',
  'max_height',
  'days_to_show',
  'show_empty_days',
  'show_empty_today',
  'empty_day_text',
  'empty_day_color',
  'split_multiday_events',
  'show_multiday_allday_time',
  'day_spacing',
  'day_separator_width',
  'day_separator_color',
  'week_separator_width',
  'week_separator_color',
  'month_separator_width',
  'month_separator_color',
  'week_number_background_color',
  'today_date_scale',
  'past_date_scale',
  'today_indicator_size',
  'time_position',
  'time_icon_size',
  // A day a few lines tall, with no room to divide among lanes, and so no line between them.
  'lanes',
  'lane_separator_width',
  'lane_separator_color',
  // Its days' lines are pills in a cell or rows a day at a time, with no items to run a line through.
  'day_line',
  // Pinned (`MONTH_PINNED`): the description, the countdown, the progress bar, the all-day
  // badge, the line limits and the icons' alignment.
  'show_description',
  'show_description_allday',
  'description_font_size',
  'description_color',
  'description_icon_size',
  'description_max_lines',
  'show_countdown',
  'show_countdown_allday',
  'countdown_max_days',
  'countdown_exact_days',
  'show_time_left',
  'show_progress_bar',
  'progress_bar_color',
  'progress_bar_height',
  'progress_bar_width',
  'allday_badge',
  'allday_badge_style',
  'allday_badge_color',
  'title_max_lines',
  'time_max_lines',
  'location_max_lines',
  'event_icon_vertical_alignment',
] as const satisfies ReadonlyArray<Types.MonthIgnoredSharedKeys>;

/**
 * What a month draws in place of the options it keeps at their shipped values, whatever the card,
 * its `month:` block or a calendar says (`Types.MonthPinnedKeys`). A day's list and the panel
 * "+N more" opens draw an event's title, time, location and forecast; its description, countdown,
 * progress bar and all-day badge are the event details' to show. Every part takes one line under
 * a narrow month's weeks (`MonthDay.monthRowsConfig`) and runs in full in the panel, so no line
 * limit and no alignment of the icons beside several lines is left to set.
 *
 * Applied last by `resolveEffectiveConfig`, which `resolveViewOption` reads, so the month's
 * grouping, its rows and the custom properties its stylesheet reads all see these values. A
 * calendar's own `show_description: true` is set aside in the day's list as well
 * (`MonthDay.monthDayLists`). The event's details show the description either way: only a
 * calendar's `private` keeps it out of them.
 * Each is `DEFAULT_CONFIG`'s value, which `tests/month-registry.test.ts` pins.
 */
export const MONTH_PINNED: {
  readonly [K in Types.MonthPinnedKeys]-?: Types.Config[K] | undefined;
} = {
  show_description: false,
  show_description_allday: true,
  description_font_size: '12px',
  description_color: 'var(--secondary-text-color)',
  description_icon_size: '14px',
  description_max_lines: 0,
  show_countdown: false,
  show_countdown_allday: true,
  countdown_max_days: undefined,
  countdown_exact_days: false,
  show_time_left: false,
  show_progress_bar: false,
  progress_bar_color: 'var(--secondary-text-color)',
  progress_bar_height: '0.75em',
  progress_bar_width: undefined,
  allday_badge: 'off',
  allday_badge_style: 'subtle',
  allday_badge_color: 'accent',
  title_max_lines: 0,
  time_max_lines: 0,
  location_max_lines: 0,
  event_icon_vertical_alignment: 'top',
};

/**
 * A key list without some of its keys, typed as exactly what it keeps.
 *
 * 🚨 Typed, not a bare `.filter()`. A bare filter types as the whole union it started from,
 * which would make the month partition assertions below read every excluded key as classified
 * while the array no longer held it: the hazard `TIME_GRID_OVERRIDE_KEYS` describes.
 *
 * @param keys - The keys to start from
 * @param excluded - The keys to leave out
 * @returns The rest, in order
 */
function withoutKeys<K extends string, E extends string>(
  keys: ReadonlyArray<K>,
  excluded: ReadonlyArray<E>,
): Array<Exclude<K, E>> {
  const left = new Set<string>(excluded);
  return keys.filter((key): key is Exclude<K, E> => !left.has(key));
}

/**
 * Options a `month:` block may override, each with a top-level counterpart.
 *
 * Column's list without the options a month grid draws nothing for, plus `multiday_banners`,
 * which Month reads as Grid does: a timed event a full day or longer is a bar across its days.
 * The presentation options stay, because the day list a month opens draws List's rows with
 * them.
 */
export const MONTH_OVERRIDE_KEYS = [
  ...withoutKeys(COLUMN_OVERRIDE_KEYS, MONTH_IGNORED_SHARED_KEYS),
  'multiday_banners',
  'scroll',
] as const;

/**
 * Month-only options: the whole card's height and its cap in the narrow form, the day width below
 * which the narrow form draws, which week the first row is and how many weeks follow it, the
 * weekend's and today's tints, which are Grid's, and the font sizes of the wide month's days. The
 * wide form's pair is the card's own `card_height` and `card_max_height`, which `month:` overrides
 * like any other layout's block.
 */
export const MONTH_ONLY_KEYS = [
  'narrow_card_height',
  'narrow_card_max_height',
  'min_day_width',
  'start',
  'modes',
  'weeks',
  'weekend_background_color',
  'today_background_color',
  'cell_event_font_size',
  'cell_time_font_size',
] as const;

/**
 * Compile-time partition check for a view's two key arrays.
 *
 * The arrays are the only thing that decides whether an override reaches the renderer:
 * {@link resolveEffectiveConfig} hoists a view's `overrideKeys` and nothing else, so a
 * key that exists on the view's override interface but appears in neither array is
 * accepted by the editor, validated, stored — and then silently replaced by the
 * top-level default at render time. There is no error and no warning; the user's
 * override simply does nothing.
 *
 * That gap cannot be closed by a test. The suite's parity tests iterate the arrays
 * themselves, so a key missing from an array is equally missing from the loop that would
 * have caught it — they are structurally incapable of seeing the omission. Mutation testing
 * confirmed it: deleting any of 24 of the 54 override keys left the entire suite green.
 *
 * These assertions close it from the other side, by starting from the interface. `as const`
 * is what makes them work — with a `ReadonlyArray<...>` annotation the element type is the
 * declared union rather than the literal contents, which would make the whole check
 * tautological.
 *
 * 🚨 Written as three reusable helpers rather than as three checks about `column`, so a
 * second view is registered by instantiating them rather than by copying them. Copying
 * is how this kind of guard stops covering the case nobody has written yet — see
 * AGENTS.md § *Proximity is not reach*. Instantiate all three for every view that owns
 * an override block; a view with no block needs none.
 */
type AssertNever<T extends never> = T;

/**
 * Keys of a view's override interface that neither array classifies.
 *
 * 🚨 The three helpers compute a leftover type; `AssertNever` is applied at each
 * instantiation below rather than inside the helper. It cannot go inside: within a
 * generic alias the leftover is still unresolved, so TypeScript cannot prove it is
 * `never` and rejects the constraint outright.
 */
type UnclassifiedKeys<
  Overrides,
  OverrideKeys extends readonly PropertyKey[],
  OnlyKeys extends readonly PropertyKey[],
> = Exclude<
  keyof Overrides,
  OverrideKeys[number] | OnlyKeys[number] | (typeof RESOLVED_BLOCK_KEYS)[number]
>;

/** Hoisted keys lacking the top-level counterpart hoisting assumes. */
type OverrideKeysWithoutCounterpart<
  Overrides,
  OverrideKeys extends readonly PropertyKey[],
> = Exclude<OverrideKeys[number], keyof Overrides & keyof Types.Config>;

/** View-only keys that do have a top-level counterpart, so belong in the other array. */
type OnlyKeysWithCounterpart<OnlyKeys extends readonly PropertyKey[]> = Extract<
  OnlyKeys[number],
  keyof Types.Config
>;

export type _AssertEveryColumnKeyClassified = AssertNever<
  UnclassifiedKeys<
    Omit<Types.ColumnOverrides, (typeof COLUMN_V8_KEYS | typeof AGENDA_KEYS)[number]>,
    typeof COLUMN_OVERRIDE_KEYS,
    typeof COLUMN_ONLY_KEYS
  >
>;
export type _AssertEveryColumnOverrideKeyHoistable = AssertNever<
  OverrideKeysWithoutCounterpart<Types.ColumnOverrides, typeof COLUMN_OVERRIDE_KEYS>
>;
export type _AssertColumnOnlyKeysHaveNoCounterpart = AssertNever<
  OnlyKeysWithCounterpart<typeof COLUMN_ONLY_KEYS>
>;

export type _AssertEveryGridKeyClassified = AssertNever<
  UnclassifiedKeys<
    Types.TimeGridOverrides,
    typeof TIME_GRID_OVERRIDE_KEYS,
    typeof TIME_GRID_ONLY_KEYS
  >
>;
export type _AssertEveryGridOverrideKeyHoistable = AssertNever<
  OverrideKeysWithoutCounterpart<Types.TimeGridOverrides, typeof TIME_GRID_OVERRIDE_KEYS>
>;
export type _AssertGridOnlyKeysHaveNoCounterpart = AssertNever<
  OnlyKeysWithCounterpart<typeof TIME_GRID_ONLY_KEYS>
>;

export type _AssertEveryListKeyClassified = AssertNever<
  UnclassifiedKeys<Types.ListOverrides, typeof LIST_OVERRIDE_KEYS, typeof LIST_ONLY_KEYS>
>;
export type _AssertEveryListOverrideKeyHoistable = AssertNever<
  OverrideKeysWithoutCounterpart<Types.ListOverrides, typeof LIST_OVERRIDE_KEYS>
>;
export type _AssertListOnlyKeysHaveNoCounterpart = AssertNever<
  OnlyKeysWithCounterpart<typeof LIST_ONLY_KEYS>
>;

export type _AssertEveryMonthKeyClassified = AssertNever<
  UnclassifiedKeys<Types.MonthOverrides, typeof MONTH_OVERRIDE_KEYS, typeof MONTH_ONLY_KEYS>
>;
export type _AssertEveryMonthOverrideKeyHoistable = AssertNever<
  OverrideKeysWithoutCounterpart<Types.MonthOverrides, typeof MONTH_OVERRIDE_KEYS>
>;
export type _AssertMonthOnlyKeysHaveNoCounterpart = AssertNever<
  OnlyKeysWithCounterpart<typeof MONTH_ONLY_KEYS>
>;
/** The keys a month grid ignores are exactly the ones its block type leaves out. */
export type _AssertMonthIgnoresWhatItsTypeOmits = AssertNever<
  Exclude<Types.MonthIgnoredSharedKeys, (typeof MONTH_IGNORED_SHARED_KEYS)[number]>
>;

/**
 * Keys every view block holds that are neither hoisted onto the effective configuration nor
 * view-only: `weather`, which a view's block holds whole and `resolveViewWeather` resolves into
 * the view's `weather`, with the card's entity.
 *
 * Kept out of the override arrays on purpose. Hoisting would lay a block's raw `weather:` over
 * the top-level one, entity and all, and the editor routes every override key into the block
 * (`routeForKey`), which would send its writes of the top-level `weather:` there too.
 */
export const RESOLVED_BLOCK_KEYS = ['weather'] as const;

export const VIEWS_WITH_WIDTH_FALLBACK: ReadonlySet<Types.EffectiveView> =
  new Set<Types.EffectiveView>(['column', 'grid']);

const SCOPE_LIST = new Set<Types.EffectiveView>(['list']);
const SCOPE_LIST_COLUMN = new Set<Types.EffectiveView>(['list', 'column']);
const SCOPE_LIST_GRID = new Set<Types.EffectiveView>(['list', 'grid']);
const SCOPE_NOT_COLUMN = new Set<Types.EffectiveView>(['list', 'grid', 'month']);
const SCOPE_GRID_MONTH = new Set<Types.EffectiveView>(['grid', 'month']);
const SCOPE_NOT_MONTH = new Set<Types.EffectiveView>(['list', 'column', 'grid']);
const SCOPE_NOT_GRID = new Set<Types.EffectiveView>(['list', 'column', 'month']);

/**
 * Which views each option actually affects. An absent key affects every view.
 *
 * Keyed by view so callers can say where an option applies, not merely that it is
 * inert somewhere. Compact limits apply only to list view for the same reason as
 * `viewAppliesCompactLimits`.
 *
 * Month draws its cells from its own rows and lines, and an event's title, time, location and
 * forecast in its day list, which is List's rows with Month's options, in the panel "+N more"
 * opens and under a narrow month's weeks. So an option a List row reads for those parts reaches
 * Month too, unless it shapes the list as a whole, and the scopes below say so wherever they name
 * List and not Month. What Month draws around its events reads fewer: it sizes its card with its
 * own heights, rules its days itself, lists one day at a time and sets its dates at one scale on
 * every day, so the shared heights, the spacing, the rules and the date scales below leave it
 * out. And it keeps the description, the countdown, the progress bar, the all-day badge, the line
 * limits and the icons' alignment at their shipped values (`MONTH_PINNED`), so those leave it out
 * as well.
 */
export const VIEW_SCOPE: Readonly<Record<string, ReadonlySet<Types.EffectiveView>>> = {
  date_vertical_alignment: SCOPE_LIST,
  today_indicator_position: SCOPE_LIST,
  compact_events_to_show: SCOPE_LIST,
  compact_days_to_show: SCOPE_LIST,
  compact_events_complete_days: SCOPE_LIST,
  // A compact card's height, which only a List card that can fold has.
  compact_card_height: SCOPE_LIST,
  compact_card_max_height: SCOPE_LIST,
  // A column reads left to right and a grid down its hours; both keep time running forward.
  event_order: SCOPE_LIST,
  // A column or grid shows its days whatever their events, so a skip would leave holes rather
  // than continue a list.
  skip_first_events: SCOPE_LIST,
  // Day Cards stand their days side by side, and turn to the next ones. So does Grid, whose hours go by
  // it (`wholeDay`). Year's Planner reads it too, from the lines as they are written
  // (`config/v8/runtime.ts` › `yearOptions`).
  scroll: SCOPE_NOT_COLUMN,
  // A column's or grid's month rule is a vertical line in the gutter between two days, which
  // has no room for words, and the Month layout draws no month separator at all.
  month_separator_label: SCOPE_LIST,
  month_separator_label_color: SCOPE_LIST,
  month_separator_label_font_size: SCOPE_LIST,

  // A month sizes its whole card with the four heights in its own block, title and toolbar
  // included, so the events area's shared height and cap have nothing to size there.
  height: SCOPE_NOT_MONTH,
  max_height: SCOPE_NOT_MONTH,

  // A month always draws its six weeks, every day of them, whatever their events: it has no day
  // count to set and no empty day to hide or fill.
  days_to_show: SCOPE_NOT_MONTH,
  show_empty_days: SCOPE_NOT_MONTH,
  show_empty_today: SCOPE_NOT_MONTH,

  // A month rules its days with hairlines of its own, and its day list holds one day, so there
  // is no space or rule between days, weeks or months for these to set.
  day_spacing: SCOPE_NOT_MONTH,
  day_separator_width: SCOPE_NOT_MONTH,
  day_separator_color: SCOPE_NOT_MONTH,
  week_separator_width: SCOPE_NOT_MONTH,
  week_separator_label: SCOPE_LIST_COLUMN,
  week_separator_color: SCOPE_NOT_MONTH,
  month_separator_width: SCOPE_NOT_MONTH,
  month_separator_color: SCOPE_NOT_MONTH,

  // A month's week numbers are plain text, in a cell's corner or a narrow form's gutter.
  week_number_background_color: SCOPE_NOT_MONTH,

  // A month sets its dates at one scale on every day, so the date line the card measures its
  // capacity from is the same in every week. Its dates take day_font_size and the 1st's month
  // month_font_size, as other layouts' do.
  today_date_scale: SCOPE_NOT_MONTH,
  past_date_scale: SCOPE_NOT_MONTH,

  // A month marks today with the tile or not at all; it draws none of the indicators this sizes.
  today_indicator_size: SCOPE_NOT_MONTH,

  // A month names its weekdays once, over their columns, and no day by its weekday, so there is
  // no weekday of today's to color. A weekend's names take weekend_weekday_color.
  today_weekday_color: SCOPE_NOT_MONTH,

  // Inert as a card-level grid override: the grid never uses the upstream list splitter.
  // All-day multi-day events become spanning banners. Grid's own daily coverage keeps
  // every timed segment timed before filters and empty-day omission run.
  split_multiday_events: SCOPE_LIST_COLUMN,

  // Only grid has an all-day band above an hour axis for a timed event to move into, and month
  // draws its all-day events as bars across their days in the same way. A list or column row of
  // the same event already reads as one row per day.
  multiday_banners: SCOPE_GRID_MONTH,

  // The layouts that give each lane a fixed place in every day, as `Lanes.LANE_VIEWS` lists them.
  // A month's day is a few lines tall, with no room to divide. How narrow a lane may be
  // decides List's fit and Grid's days; Columns' lanes are rows, which no width decides.
  // Only List falls back from its lanes.
  lanes: SCOPE_NOT_MONTH,
  // The line between two lanes: List's columns and Columns' rows. Grid's slices are told apart
  // by the labels on their blocks, and draw no line between them.
  lane_separator_width: SCOPE_LIST_COLUMN,
  lane_separator_color: SCOPE_LIST_COLUMN,
  min_lane_width: SCOPE_LIST_GRID,
  lanes_fallback: SCOPE_LIST,

  // The line through a day's items, which a List day's rows and a Columns day's stack have. A
  // grid's events sit on its hours and a month's in its cells, with no run of items to join.
  day_line: SCOPE_LIST_COLUMN,

  // Grid discards _isEmptyDay rows in sortDayEvents. show_empty_days controls which columns exist;
  // only the placeholder's text and color are irrelevant there.
  empty_day_text: SCOPE_LIST_COLUMN,
  empty_day_color: SCOPE_LIST_COLUMN,

  // Grid shows "now" with its now line, and draws no chip: `gridTimedEventContentParts`
  // clears the label whatever this resolves to.
  show_now_indicator: SCOPE_NOT_GRID,

  // Grid draws an all-day event as a banner in its own band, and `renderBanner` emits the
  // summary and nothing else — no time, no location, no description, no countdown. So the
  // five options that decide which of those an all-day row carries are computed, handed to
  // the banner, and dropped. One mechanism, five keys: they share a fate because they share
  // the renderer that ignores them, which is why they are listed together rather than as
  // five findings.
  //
  // Measured by re-render rather than by reading: flipping each against grid's effective
  // value leaves all 302 elements identical on every computed longhand and both
  // pseudo-elements, while the same flip changes the element count outright in list and
  // column. See tests/view-scope-inert.test.ts, which is that comparison as a gate.
  show_single_allday_time: SCOPE_NOT_GRID,
  // Month leaves this one out as well: its day list and panel split every multi-day event across
  // its days, so no row it draws is the multi-day all-day row this decides, and a bar's length
  // follows show_duration alone.
  show_multiday_allday_time: SCOPE_LIST_COLUMN,
  show_location_allday: SCOPE_NOT_GRID,
  // Month keeps these two at their shipped values (`MONTH_PINNED`): its rows draw no
  // description and no countdown.
  show_description_allday: SCOPE_LIST_COLUMN,
  show_countdown_allday: SCOPE_LIST_COLUMN,

  // Grid banners are title-only; its timed blocks never qualify for an all-day badge. A month
  // says "All day" in a row's time and keeps its all-day events first, so it draws no badge
  // (`MONTH_PINNED`).
  allday_badge: SCOPE_LIST_COLUMN,
  allday_badge_style: SCOPE_LIST_COLUMN,
  allday_badge_color: SCOPE_LIST_COLUMN,

  // What a month keeps at its shipped value (`MONTH_PINNED`): its rows draw an event's title,
  // time, location and forecast, each on one line under a narrow month's weeks and in full in
  // the panel, and leave the description, the countdown and the progress bar to the event's
  // details.
  show_description: SCOPE_NOT_MONTH,
  description_font_size: SCOPE_NOT_MONTH,
  description_color: SCOPE_NOT_MONTH,
  description_icon_size: SCOPE_NOT_MONTH,
  description_max_lines: SCOPE_NOT_MONTH,
  show_countdown: SCOPE_NOT_MONTH,
  countdown_max_days: SCOPE_NOT_MONTH,
  countdown_exact_days: SCOPE_NOT_MONTH,
  show_time_left: SCOPE_NOT_MONTH,
  show_progress_bar: SCOPE_NOT_MONTH,
  progress_bar_color: SCOPE_NOT_MONTH,
  progress_bar_height: SCOPE_NOT_MONTH,
  progress_bar_width: SCOPE_NOT_MONTH,
  title_max_lines: SCOPE_NOT_MONTH,
  location_max_lines: SCOPE_NOT_MONTH,
  event_icon_vertical_alignment: SCOPE_NOT_MONTH,

  // A month draws no clock beside a time: its lines show the time alone, and its day list's
  // rows put the time beside the title, whose template has none (`renderTimeBesideTitle`).
  time_icon_size: SCOPE_NOT_MONTH,

  // A grid block lays out its own rows and fits its time itself, so it has no title row for
  // the time to join: `renderTimedEvent` never passes the placement down, and the leaf never
  // reads the option for itself. tests/view-scope-inert.test.ts pins it. A month's day list puts
  // every row's time beside its title, as a phone's day list does, so a row is a line shorter
  // and its times line up at its end: `MonthDay.monthRowsConfig` sets it whatever this says.
  time_position: SCOPE_LIST_COLUMN,

  // 🚨 Not the reason it looks like. `.event` IS emitted in grid — on the timed block, on
  // the banner and on the "+N more" overflow chip — so a grep for the class finds it and
  // says the padding rule applies. It does not. The card has one stylesheet, and
  // `.grid-event` and `.grid-banner` (`styles/grid.ts`) each set their own `padding` after
  // `.event` (`styles.ts`), at the same specificity. Later wins, and every grid node carrying `.event`
  // carries one of those two. Nothing in grid consumes --calendar-card-event-spacing.
  //
  // Recorded at this length because the class match is genuinely convincing and cost one
  // wrong verdict in review before the cascade was checked.
  event_spacing: SCOPE_NOT_GRID,

  // A grid block is already a block of its own, placed by its time; the gap it keeps from
  // its neighbors belongs to the grid's own layout. Nothing in grid reads
  // --calendar-card-event-gap, and the class that draws the gap is only emitted by the list,
  // column and month renderers. A month draws it between the rows of a day's list, in the panel
  // and under a narrow month's weeks; its weeks' one-line entries sit on their lines.
  event_gap: SCOPE_NOT_GRID,

  // Grid neutralizes both of the option's clamp paths: the plain time span is blockified,
  // and `.grid-event-disclosure` resets the two properties the folded-countdown span reads
  // to what an unset option writes. Before that reset a clamp on the folded span hid the
  // whole time row. tests/view-scope-inert.test.ts pins both. A month keeps it at its shipped
  // value (`MONTH_PINNED`): one line under its weeks, in full in the panel.
  time_max_lines: SCOPE_LIST_COLUMN,

  // A grid block draws its words for the eye only, behind an accessible name of its own
  // (`.grid-event-disclosure` is aria-hidden), and reveals or withdraws its rows as it grows
  // and shrinks. A link in it would be a tab stop assistive technology cannot see, inside a
  // box often too small to aim at, so the grid draws its text as text. Its banners draw
  // titles alone.
  open_links: SCOPE_NOT_GRID,
};

/**
 * Which views a **per-entity** option affects, where that differs from the card-level
 * key of the same name. `entityScopeFor` falls back to `VIEW_SCOPE`.
 *
 * Empty is the correct state, not a hole waiting to be filled — every per-calendar
 * option currently reaches exactly the views its card-level namesake reaches, so the
 * table has nothing to say. It is kept because the divergence it expresses is real and
 * the next option to need it should have somewhere to go rather than a special case.
 *
 * It held one entry until v5: `split_multiday_events: ['list']`, on the reasoning that a
 * column is a claim about one day, so a per-entity opt-out would leave the later columns
 * of a multi-day event silently blank while another calendar on the same card stayed
 * truthful. What that never accounted for is that `column: { split_multiday_events:
 * false }` produces exactly those blank columns for every calendar at once — so the rule
 * forbade the mixed layout and permitted the uniform one, which makes it a consistency
 * preference rather than something a column could not survive. The editor meanwhile went
 * on offering the per-calendar control to a column user, storing what they chose, and
 * dropping it.
 */
export const ENTITY_VIEW_SCOPE: Readonly<Record<string, ReadonlySet<Types.EffectiveView>>> = {
  // A calendar's own, with no card-level namesake: the lane its events are drawn in, which only
  // a layout drawing lanes has (`Lanes.LANE_VIEWS`).
  lane: new Set<Types.EffectiveView>(['list', 'column', 'grid']),
  // An event is a bar in these two and stands on its own days, which is what a shade replaces.
  day_tint: new Set<Types.EffectiveView>(['month', 'year']),
  // Year's Dates counts down as its calendars say, where its page's Show Countdown stands for the
  // card's option (`year.show_countdown`).
  show_countdown: new Set<Types.EffectiveView>(['list', 'column', 'grid', 'year']),
  show_countdown_allday: new Set<Types.EffectiveView>(['list', 'column', 'year']),
  countdown_max_days: new Set<Types.EffectiveView>(['list', 'column', 'grid', 'year']),
  countdown_exact_days: new Set<Types.EffectiveView>(['list', 'column', 'grid', 'year']),
};

/**
 * Whether an option has any effect in the given view.
 *
 * @param key - Config key to test
 * @param view - View to test it against
 * @returns `true` when the option affects that view, including for every unlisted key
 */
export function appliesToView(key: string, view: Types.EffectiveView): boolean {
  const scope = Object.prototype.hasOwnProperty.call(VIEW_SCOPE, key) ? VIEW_SCOPE[key] : undefined;
  return scope === undefined || scope.has(view);
}

/**
 * Whether a view lists its days latest first: `event_order: latest_first`, in a view that
 * reads it. The one test, so the grouping and the toolbar's month cannot disagree.
 *
 * @param config - Configuration already resolved for the view
 * @param view - View being drawn
 * @returns `true` when the most recent day comes first
 */
export function listsLatestFirst(config: Types.Config, view: Types.EffectiveView): boolean {
  return config.event_order === 'latest_first' && appliesToView('event_order', view);
}

/**
 * What a value of `scroll` says.
 *
 * @param value - The option as written: YAML 1.1 reads a bare `off` as a boolean
 * @returns `off` where it is, else `auto`
 */
export const scrolling = (value: unknown): Types.Scrolling =>
  value === 'off' || value === false ? 'off' : 'auto';

/**
 * Whether a view goes on past its days as it is scrolled, as far as the card's author has a say: the
 * one reader of `scroll`, which the nearest line decides, a mode's before its layout's before the card's.
 *
 * Whether there is a height to scroll in, a limit that counts from a page's first day or an arrow that
 * leads back is for whoever runs the view to ask.
 *
 * @param config - The card's configuration, merged: its blocks are those of the modes it draws
 * @param view - The view
 * @returns True unless it is told to stop there, and false for one whose days never go on, as Grid's,
 *   whose hours do ({@link wholeDay})
 */
export function scrollsOn(config: Types.Config, view: Types.EffectiveView): boolean {
  return (
    view !== 'grid' &&
    appliesToView('scroll', view) &&
    scrolling(resolveEffectiveConfig(config, view).scroll) !== 'off'
  );
}

/**
 * Whether what List draws depends on the day its page starts with: it lists the latest day first,
 * skips events, or has a limit, which count from there.
 *
 * @param config - Configuration already resolved for List
 * @param isOut - Whether an entry's calendar is not on the card now, so its own limit counts for nothing
 * @param unfolded - Whether the card is open past its limits
 * @returns `true` where it does
 */
export function listCountsFromPage(
  config: Types.Config,
  isOut: (entry: Types.EntityConfig) => boolean = () => false,
  unfolded = false,
): boolean {
  return (
    listsLatestFirst(config, 'list') ||
    (config.skip_first_events ?? 0) > 0 ||
    (!unfolded && listHasLimit(config, isOut))
  );
}

/**
 * Whether List shows less than its days until it is unfolded: a limit on its events or days, or a
 * calendar's own.
 *
 * @param config - Configuration already resolved for List
 * @param isOut - Whether an entry's calendar is not on the card now, so its own limit counts for nothing
 * @returns `true` where it does
 */
export function listHasLimit(
  config: Types.Config,
  isOut: (entry: Types.EntityConfig) => boolean = () => false,
): boolean {
  const limits = (count: unknown) => typeof count === 'number' && Number.isFinite(count);
  return (
    limits(config.compact_events_to_show) ||
    (config.compact_days_to_show ?? Infinity) < config.days_to_show ||
    config.entities.some(
      (entry) => typeof entry !== 'string' && limits(entry.compact_events_to_show) && !isOut(entry),
    )
  );
}

/**
 * Whether List's columns turn by pages though they may scroll on: where {@link listCountsFromPage}, and
 * for any limit on the days, however many a page has, since scrolling on would show more than that.
 *
 * @param config - Configuration already resolved for List
 * @param isOut - Whether an entry's calendar is not on the card now
 * @returns `true` where they do
 */
export const listKeepsPages = (
  config: Types.Config,
  isOut?: (entry: Types.EntityConfig) => boolean,
): boolean => config.compact_days_to_show !== undefined || listCountsFromPage(config, isOut);

/**
 * Whether an option is worth setting on the shared base rather than in a view block.
 *
 * 🚨 The answer is *more than one view*, not *any view*. The shared workspace exists to
 * set a value once for every layout that reads it, so a key only one layout reads has no
 * business there — putting `today_indicator_position` on the shared base would offer the
 * user a control that is, by construction, list's alone.
 *
 * This is why widening the workspace type is not enough on its own. The obvious repair
 * for the compiler error this answers is `scope.has(workspace)`, which is `false` for
 * every scoped key when the workspace is `'shared'` — so the shared base would withhold
 * precisely the keys it is for, silently and while typechecking.
 *
 * 🚨 An unscoped key is *not* automatically shared, which is where this parts company with
 * `appliesToView`. A block-only key such as `hour_height` or `min_day_width` has no
 * `VIEW_SCOPE` entry because it has no top-level home at all — it exists only inside a
 * block. Treating "unscoped" as "shared" there offered the control on the shared base and
 * would have written the value to the top level, where nothing ever reads it: the exact
 * silent-wrong-destination bug the view-first editor was built to remove.
 *
 * @param key - Config key to test
 * @param scopeFor - How to look the key's scope up; defaults to the card-level scope
 * @returns Whether more than one view reads it at the top level
 */
export function appliesToSharedBase(
  key: string,
  scopeFor: (key: string) => ReadonlySet<Types.EffectiveView> | undefined = (candidate) =>
    Object.prototype.hasOwnProperty.call(VIEW_SCOPE, candidate) ? VIEW_SCOPE[candidate] : undefined,
): boolean {
  if (BLOCK_ONLY_KEYS.has(key)) return false;

  const scope = scopeFor(key);
  return scope === undefined || scope.size > 1;
}

/**
 * The scope of an option as configured on a single calendar.
 *
 * @param key - Config key to test
 * @returns The views it affects, or `undefined` when it affects all of them
 */
export function entityScopeFor(key: string): ReadonlySet<Types.EffectiveView> | undefined {
  if (Object.prototype.hasOwnProperty.call(ENTITY_VIEW_SCOPE, key)) {
    return ENTITY_VIEW_SCOPE[key];
  }
  return Object.prototype.hasOwnProperty.call(VIEW_SCOPE, key) ? VIEW_SCOPE[key] : undefined;
}

// Fetch-time options cannot become view overrides because switching views must not refetch.
//
// `days_to_show` left this set in v5. It does decide what is loaded, but not per view: the
// card loads the longest count among the views it can show (`loadedDaysToShow`), and each
// view draws a prefix of that one load. `start_date` stays, because a view starting on a
// different day would need a load of its own.
//
// Exported so `tests/view-config.test.ts` can iterate this set rather than keep a second
// hand-written copy of it. The two lists were maintained in parallel, which gated the
// removal direction only: adding an eighth key here and to `COLUMN_OVERRIDE_KEYS` left a
// literal list of seven unchanged and nothing failed, so the override was accepted, stored,
// and then ignored at fetch time — a no-op wearing the costume of a feature.
//
// `weather` here is the top-level block written before v6, and `weather_entity` the entity
// every layout draws from: each decides the forecast subscription, which is shared by every
// view. A view block's own `weather:` is per view (`RESOLVED_BLOCK_KEYS`), and the forecasts it
// needs are subscribed for every view the card can show at once (`weatherForecastTypes`).
//
// `profiles` holds the card's calendars and lists since v7.2, as `entities` and `todo_lists` did
// before it, so each decides what is loaded for every view; written inside a view block, it is
// reported as an option to move to the top level rather than as one the card does not know.
export const FETCH_TIME_KEYS: ReadonlySet<string> = new Set([
  'entities',
  'profiles',
  'todo_lists',
  'start_date',
  'first_day_of_week',
  'weather',
  'weather_entity',
  'refresh_interval',
  'refresh_on_navigate',
]);

//-----------------------------------------------------------------------------
// COLUMN-ONLY DEFAULTS
//-----------------------------------------------------------------------------

/**
 * Defaults for column-only options with no top-level counterpart.
 *
 * `DEFAULT_CONFIG.column` stays `undefined` so an empty `column: {}` block remains
 * equivalent to no block. Defaults for keys inside the block live here instead.
 *
 * The chosen values make an absent `column:` block a visual no-op relative to the
 * list view's own defaults:
 *
 * - `day_header_gap` is `8px` — the vertical space between a day's header and its
 *   first event. The separator, when present, sits centered in that gap.
 * - `day_header_separator_width` is `0px` — no rule by default. `day_header_gap`
 *   keeps the header spacing stable when the rule is off.
 * - `day_header_separator_color` is the theme's text color at 18%, the card's rule under a
 *   header in every layout, as strong again as the theme's divider at its usual 12%, so the
 *   header reads as set apart from what it heads.
 */
export const COLUMN_DEFAULTS = {
  day_header_gap: '8px',
  day_header_separator_width: '0px',
  day_header_separator_color: 'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',

  // Chosen so three default columns fit inside a 500px Home Assistant section after
  // card padding, gutters and half the hysteresis band are included.
  min_day_width: 140,

  // Preserves the wholesale fallback unless a user explicitly opts into cramping.
  // Deliberately written bare rather than cast to `Types.ColumnMinDaysFallback`:
  // the surrounding `as const` already narrows it to the literal, so the cast bought
  // nothing, and `check:docs` reconciles this table by reading the source text --
  // an inline assertion there reads as a default of "'list' as Types..." and fails.
  min_days_fallback: 'list',
} as const;

/**
 * The fewest day columns Columns sheds to while `min_days_to_show` is unset and the card pages:
 * one, as Grid's. A card that pages keeps the layout its switcher marks down to a single day
 * rather than turning into a list, so a phone too narrow for two days with lanes shows one day
 * with a row per calendar (backlog item 663). Never more than the layout's own `days_to_show`. A
 * card without the date navigation keeps every day or falls back to the list instead, since
 * nothing would reach a day it shed (`resolveMinDaysToShow`).
 *
 * Not in {@link COLUMN_DEFAULTS}, because it is not the default everywhere: under
 * `min_days_fallback: cramp` an unset floor is every day, so "keep the columns, narrower" keeps
 * them all (`resolveMinDaysToShow`). `check:docs` reads the number from this line.
 */
export const COLUMN_MIN_DAYS_DEFAULT = 1;

/**
 * Defaults for grid-only options.
 *
 * `07:00`–`22:00` covers a domestic day without wasting a third of the axis on hours
 * nothing is scheduled in. Those times are hard draw bounds for the timed axis:
 * events entirely outside are not drawn, partial overlaps are clipped, and a fixed
 * `height` compresses this same band rather than scrolling hours past the bounds
 * (the all-day band is what scrolls under a fixed height).
 *
 * `hour_height` is a CSS length rather than a number so it can be given in `em` and
 * track the font, and so `calc()` works. It sets the intrinsic height only — under
 * a fixed `height` the axis compresses to the card instead. `48px` is what macOS
 * Calendar gives an hour, and it is enough to seat two stacked lines of event text.
 *
 * `slot_minutes: 60` rules once an hour, so the ruling and the labels say the same thing.
 * A half-hour default drew a second, unlabeled rule between every pair of hours, which
 * doubles the horizontal lines on the card without adding a single readable landmark —
 * the eye then has to count rules to find an hour. A finer setting is still there for
 * anyone scheduling in fifteen-minute blocks, and the hour rule is drawn over the slot
 * rule so it stays findable when they do.
 *
 * `weekend_background_color` tints the weekend columns, which is what makes a week
 * scannable at a glance rather than readable one header at a time. It is grid-only rather
 * than a shared option with a per-view default, for the reason its declaration in
 * `types.ts` gives: a grid column is the same height whatever is in it, and a column-view
 * column is not. The value is a mix rather than a fixed gray so that it darkens a light
 * theme and lightens a dark one; `color-mix` is Chrome 111, well under the Chrome 117
 * floor grid view already sets with `subgrid`, but Safari 16.0 and 16.1 have `subgrid`
 * without it, and there the card writes a gray instead (`ColorMix.floorColor`). Which days
 * are shaded comes from the country set in Home Assistant, or its language when no country
 * is set, so this is Friday and Saturday in an Israeli household whatever language it runs
 * in.
 *
 * `today_background_color` is the same stripe for today's column, and the one tint here that
 * ships off: `transparent` paints nothing, so a card that never sets it draws exactly what it
 * drew before the option existed. Where today is a weekend day it replaces the weekend tint
 * rather than stacking on it; see `renderWeekendStripes`.
 *
 * The five text colors start at `accent`, so a grid block's text is its own calendar's
 * color the way macOS Calendar draws it. Grid only, and for the same reason as the weekend
 * tint: the tinted block behind the text is what makes colored text cohere, and a list row
 * has no such ground — colored text on the card background reads as a fault rather than as
 * a grouping. All five stay independently settable, here and at the card level, because
 * the sentinel is a value rather than a mode.
 *
 * `max_simultaneous_events: 3` is where blocks stop carrying readable text at a typical
 * card width. `axis_width` sizes to its own labels by default, so the gutter follows
 * whichever visible label is widest while keeping fixed inline padding around it.
 *
 * `overlap_layout: 'cascade'` is what a reader already knows from macOS and Google
 * Calendar, and it is what keeps a narrow dashboard column readable: a day-long trip or a
 * school morning no longer halves the width of everything inside it for its whole length.
 * `columns` stays one option away for anyone who reads a day by counting parallel lanes.
 *
 * 🚨 Three rules ship the same gray and the repetition is the design, not a missed
 * constant. `hour_line_*`, `allday_band_line_*` and — over in the grid's divergent-default
 * table below — `day_separator_*` each carry `var(--divider-color)` at 75%, the card's rule
 * between parts of one whole in every layout, as Month's cells are ruled. The fourth,
 * `day_header_separator_*`, is the rule under the date row, which takes the card's stronger
 * header rule, the theme's text color at 18%, as Month's under its weekday names does.
 * Splitting them apart was a change of *which option controls what*, not of how anything
 * looks. Factoring the value into one binding would put four independently settable
 * options back on one string, which is the coupling this split exists to remove; it would
 * also read to `check:docs`, which reconciles this table as source text, as a default of
 * literally `GRID_RULE_COLOR`.
 *
 * 🚨 Do not name that table in this comment. `check:docs` locates it with a regular
 * expression anchored on its name and running to the next `=`, so a mention here matches
 * first and the gate then reconciles the wrong table — it read every key below as a
 * divergent default and reported 35 errors.
 *
 * `day_header_separator_*` defaults to `1px` **here and `0px` in column**, because it
 * draws a different thing in each. In column it is an optional per-day rule inside a day's
 * own header, off unless asked for. In grid it is the rule between the date row and the
 * all-day band — a rule the grid has always drawn, previously out of `day_separator_*`.
 * So the option's grid default is the width that boundary is already drawn at, and
 * setting it to `0px` is now how a user removes a rule they could not previously reach.
 *
 * `hour_line_*` and `allday_band_line_*` are literals rather than derived from each other
 * or from anything else. The band rule used to be `scaleLength(day_separator_width, 2)`,
 * which held macOS Calendar's proportion at whatever width one option was set to — a good
 * trade while a single option drove every rule in the grid, and an invisible coupling the
 * moment they are separable. `2px` is what that derivation produced at the shipped `1px`,
 * so the default is unchanged and the relationship is now something a user can break.
 */
export const TIME_GRID_DEFAULTS = {
  day_header_gap: '8px',
  day_header_separator_width: '1px',
  day_header_separator_color: 'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',

  // A grid column carries positioned blocks rather than a full text list, so it can be
  // narrower than column view's 140px default. The width threshold also reserves the
  // time axis and the extra gap between that axis and the first day.
  min_day_width: 100,

  // A one-column grid is a useful day view with a now line, so grid sheds columns down to
  // one by default, with or without the date navigation. Column view sheds to one too, but only
  // where the card pages (`COLUMN_MIN_DAYS_DEFAULT`).
  min_days_to_show: 1,

  // Preserves the wholesale fallback unless a user explicitly opts into cramping.
  min_days_fallback: 'list',

  start_time: '07:00',
  end_time: '22:00',
  next_day_at: NEXT_DAY_AT.midnight,
  slot_minutes: 60,
  weekend_background_color: 'color-mix(in srgb, var(--primary-text-color) 4%, transparent)',
  today_background_color: 'transparent',
  hour_height: '48px',
  show_now_line: true,
  max_simultaneous_events: 3,
  overlap_layout: 'cascade',
  lane_headers: 'auto',
  allday_band_max_rows: 3,
  axis_width: 'max-content',
  show_axis_labels: true,
  axis_label_minutes: 60,
  hour_line_width: '1px',
  hour_line_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
  allday_band_line_width: '2px',
  allday_band_line_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
} as const;

/**
 * Value type a column-only option resolves to.
 *
 * Derived from `COLUMN_DEFAULTS`; the conditional widens numeric literals so user
 * values such as `220` remain assignable.
 */
type ColumnOptionValue<K extends keyof typeof COLUMN_DEFAULTS> =
  (typeof COLUMN_DEFAULTS)[K] extends number ? number : string;

/**
 * Normalizes a column-only option value to a usable value of its declared type.
 *
 * Numeric column-only values do not pass through `normalizeConfig`, so invalid
 * `min_day_width` values are caught here before they can break threshold arithmetic.
 *
 * Length-valued keys accept a bare number from either source — YAML's `day_header_gap: 12`
 * and the visual editor's text field, which hands back the *string* `'12'`. Both are
 * turned into `'12px'` by the same {@link coercePixelLengthAgainst} the rest of the
 * config uses, which infers length-ness from the shipped default rather than from a
 * hand-maintained list. There is no valid unitless CSS length, so a bare number is already
 * broken wherever one is expected: `border-top-width:12` is written to the style attribute
 * and then discarded by the browser, leaving the separator invisible with no error.
 *
 * @param key - Option being resolved
 * @param value - Raw configured value, which YAML or the editor may have typed as a number
 * @returns A value of the key's declared type
 */
export function normalizeColumnValue(
  key: keyof typeof COLUMN_DEFAULTS,
  value: unknown,
): string | number {
  const fallback = COLUMN_DEFAULTS[key];

  if (typeof fallback === 'number') {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }

  if (key === 'min_days_fallback') {
    return value === 'cramp' || value === 'list' ? value : fallback;
  }

  return String(coercePixelLengthAgainst(fallback, value, key));
}

/**
 * Resolves a Category C column-only option.
 *
 * These keys have no inheritance step: the value is present in the block or falls
 * back to `COLUMN_DEFAULTS`.
 *
 * @param config - Merged configuration, defaults already applied
 * @param key - Column-only option to resolve
 * @returns The configured value, or its default
 */
export function resolveColumnOption<K extends keyof typeof COLUMN_DEFAULTS>(
  config: Types.Config,
  key: K,
): ColumnOptionValue<K> {
  // Reached through the registry rather than as `config.column`, so this is one fewer
  // place a second view's block has to be threaded into by hand. The export keeps its
  // column name because that is what it resolves; a sibling view gets its own.
  const overrides = blockValues(config, 'column');

  if (overrides && hasOverride(overrides, key)) {
    return normalizeColumnValue(
      key,
      (overrides as Types.ColumnOverrides)[key],
    ) as ColumnOptionValue<K>;
  }

  return COLUMN_DEFAULTS[key] as ColumnOptionValue<K>;
}

/**
 * Value type a grid-only option resolves to.
 *
 * Derived from {@link TIME_GRID_DEFAULTS}; the conditionals widen the literals so a user
 * value such as `'06:30'` or `60` stays assignable.
 */
type TimeGridOptionValue<K extends keyof typeof TIME_GRID_DEFAULTS> =
  (typeof TIME_GRID_DEFAULTS)[K] extends boolean
    ? boolean
    : (typeof TIME_GRID_DEFAULTS)[K] extends number
      ? number
      : string;

/**
 * A pixel length the axis reservation can read: digits, optional decimals, `px`.
 *
 * Shared deliberately between {@link normalizeAxisWidth}, which decides what may be
 * painted, and {@link dayColumnViewOverheadPx}, which reserves the painted width in
 * pixels. They are the two halves of one contract, so a second copy of this pattern is
 * a way for them to disagree — which is the defect this constant exists to close, and
 * which case-sensitivity alone has already produced here once.
 *
 * Carries a capture group for the reservation's `exec`; the normalizer only tests.
 * No `g` flag, so there is no `lastIndex` for the two callers to share.
 */
const AXIS_WIDTH_PX = /^(\d+(?:\.\d+)?)px$/i;

/**
 * A pixel length as CSS writes one, `.5px`, `+12px` and `1e1px` among them, but none below 0. Apart
 * from {@link AXIS_WIDTH_PX}, which says what the card reckons with: read wider, that would take axis
 * widths it folds to the default, and change how many days fit.
 */
const PLAIN_PX = /^\+?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?px$/i;

/**
 * Whether an axis width or a gutter is a plain pixel length ({@link PLAIN_PX}), which every box laid
 * out with the grid's columns resolves alike, unlike a width sized to the axis labels or a
 * percentage.
 *
 * @param value - The length as resolved
 * @returns True for a plain pixel length
 */
export function isPlainPx(value: string): boolean {
  return PLAIN_PX.test(value.trim());
}

/**
 * Normalizes `axis_width` to a value the browser and the width fitter read the same way.
 *
 * `axis_width` is written straight into `grid-template-columns`, so the browser honors any
 * CSS length — while {@link dayColumnViewOverheadPx} has to reserve that gutter in pixels
 * *before* the grid exists, and can only read {@link AXIS_WIDTH_PX} and `max-content`.
 * Anything else painted at its true width and reserved 48px, so the fitter granted day
 * columns the card had no room for and the tracks fell below `min_day_width`.
 *
 * Teaching the reservation `em`/`rem`/`%`/`calc()` is not on the table: it runs before
 * layout, so it cannot measure a painted track — {@link GRID_MAX_CONTENT_AXIS_PX} states
 * that — `calc()` needs a CSS parser, and `em` resolves against a font size that is itself
 * free-form. Half of that would leave the same defect, rarer and harder to find. So the two
 * sides are instead made to agree by construction: accept only what both can read, and fold
 * the rest to the shipped default. `setConfig` warns when it folds, so the substitution is
 * visible rather than silent.
 *
 * Runs **after** {@link coercePixelLengthAgainst} rather than before it. `axis_width` is in
 * {@link LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT}, so a bare `128` from YAML or from the
 * editor's text field is already a supported spelling of `128px`; validating first would
 * mean restating that rule here, and `config.ts` keeps it in one place precisely so the two
 * tables of lengths cannot drift apart. Ordering it after also means exactly one
 * accept-test, against a value already in its final spelling.
 *
 * @param value - Raw configured value
 * @returns The value to paint, and whether it replaced one the reservation cannot read
 */
export function normalizeAxisWidth(value: unknown): { value: string; usedFallback: boolean } {
  const fallback = TIME_GRID_DEFAULTS.axis_width;
  const coerced = String(coercePixelLengthAgainst(fallback, value, 'axis_width'));

  if (coerced === 'max-content' || AXIS_WIDTH_PX.test(coerced)) {
    return { value: coerced, usedFallback: false };
  }

  return { value: fallback, usedFallback: true };
}

/**
 * Whether a line says how tall an hour of Grid is: an empty one doesn't.
 *
 * @param value - `hour_height` as written
 * @returns Whether it does
 */
export const saysHour = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '';

/**
 * Normalizes a grid-only option to a usable value of its declared type.
 *
 * These values never pass through `normalizeConfig`, so a malformed `slot_minutes` or a
 * unitless `hour_height` is caught here rather than reaching a stylesheet. `slot_minutes`
 * is clamped to the declared union instead of treated as an arbitrary positive number:
 * older editor builds could write `"60"`, and that should normalize to the numeric value
 * the type promises rather than widening the runtime vocabulary. Length-valued keys
 * accept a bare number from YAML or the editor's text field and gain `px`, for the reason
 * {@link normalizeColumnValue} documents: there is no valid unitless CSS length, so
 * `height:48` is written to the style attribute and silently discarded.
 *
 * `start_time` and `end_time` are deliberately **not** validated here — they are a pair,
 * and a bad half must reset both. {@link Grid.resolveBand} owns that.
 *
 * `axis_width` is the one length narrower than "any CSS length": it is reserved in pixels
 * before layout exists, so {@link normalizeAxisWidth} folds anything the reservation
 * cannot read back to the shipped default.
 *
 * @param key - Option being resolved
 * @param value - Raw configured value
 * @returns A value of the key's declared type
 */
export function normalizeTimeGridValue(
  key: keyof typeof TIME_GRID_DEFAULTS,
  value: unknown,
): string | number | boolean {
  const fallback = TIME_GRID_DEFAULTS[key];

  if (key === 'min_days_fallback') {
    return value === 'cramp' || value === 'list' ? value : fallback;
  }

  if (key === 'overlap_layout') {
    return value === 'cascade' || value === 'columns' ? value : fallback;
  }

  if (key === 'lane_headers') {
    return value === 'never' ? value : fallback;
  }

  if (typeof fallback === 'boolean') {
    return typeof value === 'boolean' ? value : fallback;
  }

  if (typeof fallback === 'number') {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
    if (key === 'slot_minutes') {
      return [15, 20, 30, 60].includes(parsed) ? parsed : fallback;
    }
    if (key === 'axis_label_minutes') {
      return [30, 60, 120, 180].includes(parsed) ? parsed : fallback;
    }
    if (key === 'allday_band_max_rows' || key === 'max_simultaneous_events') {
      return Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.floor(parsed)) : fallback;
    }
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }

  if (key === 'next_day_at') return isNextDayAt(value) ? value : fallback;

  // Times are validated as a pair, not individually — see the docblock.
  if (key === 'start_time' || key === 'end_time') {
    // Keep numeric input editable but invalid; replacing it with one endpoint's
    // default would hide the error from the joint band validator.
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }

  // Colors, not lengths. The pixel coercion below infers length-ness from the shipped
  // default, and these are a `color-mix()` and `transparent` rather than `px` strings, so
  // they would in fact fall through unchanged — but only by accident of the defaults'
  // spelling. Stated here so that changing a default to a plain `#eee` cannot silently
  // turn a bare `0` into `0px`.
  if (key === 'weekend_background_color' || key === 'today_background_color') {
    return typeof value === 'string' ? value : fallback;
  }

  // A length, but not a free one: it is reserved in pixels before the grid is laid out.
  // See {@link normalizeAxisWidth} for why the accepted set is this narrow, and why the
  // check runs after the pixel coercion rather than before it.
  if (key === 'axis_width') {
    return normalizeAxisWidth(value).value;
  }

  return String(coercePixelLengthAgainst(fallback, value, key));
}

/**
 * Resolves a grid-only option.
 *
 * No inheritance step: the value is in the `time_grid:` block or falls back to
 * {@link TIME_GRID_DEFAULTS}.
 *
 * @param config - Merged configuration, defaults already applied
 * @param key - Grid-only option to resolve
 * @returns The configured value, or its default
 */
export function resolveTimeGridOption<K extends keyof typeof TIME_GRID_DEFAULTS>(
  config: Types.Config,
  key: K,
): TimeGridOptionValue<K> {
  const overrides = blockValues(config, 'grid');

  if (overrides && hasOverride(overrides, key as keyof Types.ColumnOverrides)) {
    return normalizeTimeGridValue(
      key,
      (overrides as Record<string, unknown>)[key],
    ) as TimeGridOptionValue<K>;
  }

  return TIME_GRID_DEFAULTS[key] as TimeGridOptionValue<K>;
}

/**
 * The minute of the day from which Grid starts with the next day (`next_day_at`).
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The minute, or null where it does at midnight, as every other layout
 */
export function gridNextDayMinute(config: Types.Config): number | null {
  const at = resolveTimeGridOption(config, 'next_day_at');
  if (at === NEXT_DAY_AT.midnight) return null;
  return nextDayMinute(at, gridHours(config).set);
}

/** The hours of a Grid: those its author set, and those it draws. */
export interface GridHours {
  /** From `start_time` to `end_time`: what is in view before anyone scrolls. */
  readonly set: GridBand;
  /** The same, or the whole day where the card scrolls through it. */
  readonly drawn: GridBand;
}

/**
 * The hours of a Grid. The one place that says which are drawn, so whatever draws, measures, finds or
 * drops something on them agrees.
 *
 * @param config - The configuration, resolved for Grid
 * @returns The hours set and the hours drawn
 */
export function gridHours(config: Types.Config): GridHours {
  const set = resolveBand(
    resolveTimeGridOption(config, 'start_time'),
    resolveTimeGridOption(config, 'end_time'),
  );
  const drawn = config._gridWholeDay ? { ...set, startMin: 0, endMin: MINUTES_PER_DAY } : set;
  return { set, drawn };
}

/**
 * A Grid's configuration, marked where it draws the whole day and scrolls through it: on every card but
 * a phone's, where a finger scrolls the page, unless its author has the hours stop (`scroll: off`).
 *
 * @param config - The configuration, resolved for Grid
 * @param phone - Whether the card is on a phone
 * @returns It, or a new one with the mark
 */
export const wholeDay = (config: Types.Config, phone: boolean): Types.Config =>
  phone || scrolling(config.scroll) === 'off' ? config : { ...config, _gridWholeDay: true };

/**
 * Whether the events area has a height of its own: `height` with a length, which its content then
 * scrolls in. `max_height` only caps it.
 *
 * @param config - The configuration drawn
 * @returns True for a length
 */
export function fixedHeight(config: Pick<Types.Config, 'height'>): boolean {
  return config.height != null && config.height !== '' && config.height !== 'auto';
}

/**
 * Week rows a calendar month draws (`month → start: month`): enough for any month, however its
 * first day falls. Also the most `month → weeks` draws.
 */
export const MONTH_ROWS = 6;

/** Days a calendar month draws. */
export const MONTH_DAYS = MONTH_ROWS * 7;

/**
 * Defaults for month-only options.
 *
 * The narrow form's heights, `narrow_card_height` and `narrow_card_max_height`, have no default
 * here: unset, each takes the card's `card_height` and `card_max_height` as Month resolves them
 * (`resolveCardSize`).
 *
 * `min_day_width` is the day width below which the month draws its narrow form. At the shipped
 * sizes a wide day 64px across cuts every title to four or five letters and drops every time,
 * which reads worse than the narrow form's list; from about 80px a title keeps a word or two,
 * so the narrow form takes every card narrower than 594px, a phone's and a narrow column's,
 * and the wide one comes back from 622px: the one wide line ({@link monthWideLine}).
 *
 * The two tints are Grid's, read from {@link TIME_GRID_DEFAULTS} so the two layouts cannot ship
 * different ones: the weekend's a faint mix of the theme's text color, which darkens a light theme
 * and lightens a dark one, and today's `transparent`, off.
 *
 * `cell_event_font_size` and `cell_time_font_size` size what the wide month draws in its days, a
 * line's or a bar's title and its time: 12px titles, with 10px times, about 0.83 of them, since a
 * day is a seventh of the card wide and holds its lines one under another. The stylesheet's line
 * geometry is scaled from the 12px title (`.month-line`), and the month's dates, weekday names and
 * week numbers from it too ({@link MONTH_DEFAULT_OVERRIDES}). A day's list and the panel keep
 * `event_font_size` and `time_font_size`.
 *
 * `start` is `month`, the week of the 1st, so a month shows a calendar month; `weeks` is read only
 * under `start: week` ({@link monthWeekRows}), and its default draws the six a month draws.
 */
export const MONTH_DEFAULTS = {
  min_day_width: 80,
  start: 'month',
  modes: ['month', 'week', 'day_list'],
  weeks: MONTH_ROWS,
  weekend_background_color: TIME_GRID_DEFAULTS.weekend_background_color,
  today_background_color: TIME_GRID_DEFAULTS.today_background_color,
  cell_event_font_size: '12px',
  cell_time_font_size: '10px',
} as const;

/**
 * Value type a month-only option resolves to, derived from {@link MONTH_DEFAULTS}.
 */
type MonthOptionValue<K extends keyof typeof MONTH_DEFAULTS> = K extends 'start'
  ? Types.MonthStart
  : K extends 'modes'
    ? NonNullable<Types.MonthOverrides[K]>
    : (typeof MONTH_DEFAULTS)[K] extends number
      ? number
      : string;

/**
 * Normalizes a month-only option to a usable value of its declared type.
 *
 * These values never pass through `normalizeConfig`, so a malformed one is caught here. A
 * length accepts a bare number from YAML or the editor's text field and gains `px`, for the
 * reason {@link normalizeColumnValue} gives. The card's height and cap take `auto` and `none` as
 * well, and fold anything else that is not a length to them. `min_day_width` is a width above
 * zero. `start` is `week`, `day_list` or `month`, anything else `month`; `modes` those of the three
 * it names, every one where it is no list; `weeks` a whole number from 1 to 6, rounded and
 * held there, and anything that is no number 6. The two tints take any string, as
 * Grid's do ({@link normalizeTimeGridValue}), and the two cell sizes any font size the card's own
 * take.
 *
 * @param key - Option being resolved
 * @param value - Raw configured value
 * @returns A value of the key's declared type
 */
export function normalizeMonthValue(
  key: keyof typeof MONTH_DEFAULTS,
  value: unknown,
): string | number | ReadonlyArray<string> {
  if (key === 'modes') {
    const all = MONTH_DEFAULTS.modes;
    return Array.isArray(value) ? all.filter((mode) => (value as unknown[]).includes(mode)) : all;
  }

  const fallback = MONTH_DEFAULTS[key];

  if (key === 'start') {
    return value === 'week' || value === 'day_list' ? value : 'month';
  }

  if (key === 'weeks') {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed)
      ? Math.min(MONTH_ROWS, Math.max(1, Math.round(parsed)))
      : MONTH_DEFAULTS.weeks;
  }

  if (typeof fallback === 'number') {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }

  // Font sizes, judged as the card's own are, and folded to the block's default.
  if (key === 'cell_event_font_size' || key === 'cell_time_font_size') {
    return toValidFontSize(value) ?? fallback;
  }

  // Colors, not lengths, for the reason Grid's normalizer gives: the pixel coercion below infers
  // a length from the default's spelling, which a color default only escapes by accident.
  if (key === 'weekend_background_color' || key === 'today_background_color') {
    return typeof value === 'string' ? value : fallback;
  }

  // Lengths or a keyword, whose default is the keyword, so the pixel coercion below would read
  // them as strings and keep a blank value as written.

  return String(coercePixelLengthAgainst(fallback, value, key));
}

/**
 * Resolves a month-only option.
 *
 * No inheritance step: the value is in the `month:` block or falls back to
 * {@link MONTH_DEFAULTS}.
 *
 * @param config - Merged configuration, defaults already applied
 * @param key - Month-only option to resolve
 * @returns The configured value, or its default
 */
export function resolveMonthOption<K extends keyof typeof MONTH_DEFAULTS>(
  config: Types.Config,
  key: K,
): MonthOptionValue<K> {
  const overrides = blockValues(config, 'month');

  if (overrides && hasOverride(overrides, key as keyof Types.ColumnOverrides)) {
    return normalizeMonthValue(
      key,
      (overrides as Record<string, unknown>)[key],
    ) as MonthOptionValue<K>;
  }

  return MONTH_DEFAULTS[key] as unknown as MonthOptionValue<K>;
}

/** The lines a day of Agenda's Summary may take, in the editor's order; 0 is all of them. */
export const SUMMARY_LINES: ReadonlyArray<Types.SummaryLines> = [1, 2, 3, 0];

/**
 * How Agenda's lists mark a new month where no line says otherwise, each value on its own: its name in
 * secondary text, with a hairline in the divider's color beside it. A card without the name has no
 * hairline either, unless its author writes a width.
 */
export const MONTH_MARK = {
  month_separator_width: '1px',
  month_separator_color: 'var(--divider-color)',
  month_separator_label_color: 'var(--secondary-text-color)',
} as const satisfies Partial<Types.Config>;

/**
 * What a week's dates over its days bring along where no line says otherwise: a hairline after them in
 * the divider's color, and no name for a month, which the dates already say.
 */
export const WITH_WEEK_DATES = {
  week_separator_width: '1px',
  week_separator_color: 'var(--divider-color)',
  month_separator_label: false,
} as const satisfies Partial<Types.Config>;

/**
 * Whether Agenda writes each week's dates over its first day (`week_separator_label`).
 *
 * @param config - Configuration as `config/v8/runtime.ts` hands it on
 * @param view - Which of Agenda's two views draws it
 * @returns `true` where it does
 */
export const namesWeeks = (config: Types.Config, view: 'list' | 'column'): boolean =>
  (blockValues(config, view) as Types.AgendaOverrides | undefined)?.week_separator_label === true;

/**
 * The background Agenda draws behind a weekend's dates.
 *
 * @param config - Configuration as `config/v8/runtime.ts` hands it on
 * @param view - Which of Agenda's two views draws it
 * @returns `weekend_background_color`, or undefined where none is set
 */
export function weekendDateColor(
  config: Types.Config,
  view: 'list' | 'column',
): string | undefined {
  const written = (blockValues(config, view) as Types.AgendaOverrides | undefined)
    ?.weekend_background_color;
  return typeof written === 'string' && written.trim() !== '' ? written : undefined;
}

/**
 * How many lines a day takes at most where Agenda is drawn as its Summary: `agenda.summary.lines`,
 * one where it is unwritten or no number a day can have, 0 for as many as it needs.
 *
 * @param config - Configuration, merged or resolved for List
 * @returns The lines, or undefined where a List is drawn
 */
export function summaryLines(config: Types.Config): Types.SummaryLines | undefined {
  const block = blockValues(config, 'list') as Types.SummaryBlock | undefined;
  if (block?.mode !== 'summary') return undefined;
  return linesOf(block.lines);
}

/**
 * Whether nobody wrote a width for the line beside a month's name, so that a week's line goes before it.
 * A card of before v8 with a line of 1px in the divider's color looks the same and keeps its own line
 * there, so no look at the values tells.
 *
 * @param config - Configuration, resolved or as `config/v8/runtime.ts` hands it on
 * @returns `true` where it is
 */
export const hasQuietMonths = (config: Types.Config): boolean =>
  (blockValues(config, 'list') as Types.SummaryBlock | undefined)?.quiet_months === true;

/**
 * Whether Agenda's list is drawn as its Column List, where that has the room.
 *
 * @param config - Configuration, resolved or as `config/v8/runtime.ts` hands it on
 * @returns `true` where it is
 */
export const isColumnList = (config: Types.Config): boolean =>
  (blockValues(config, 'list') as Types.SummaryBlock | undefined)?.mode === 'column_list';

/** How wide Column List's columns are unless their author says. */
export const COLUMN_LIST_WIDTH = '260px';

/** The least they are, whatever is written: a date and a word or two of its events beside it. */
export const COLUMN_LIST_LEAST_WIDTH = '160px';

/**
 * How wide each of Column List's columns is, whatever the card's width, as written: larger text makes it
 * wider.
 *
 * @param config - Configuration as `config/v8/runtime.ts` hands it on
 * @returns The width: `agenda.column_list.column_width`, or the default where it is no length
 */
export function columnListWidth(config: Types.Config): string {
  const written = (blockValues(config, 'list') as Types.ListBlock | undefined)?.column_width;
  const length = coercePixelLengthAgainst(COLUMN_LIST_WIDTH, written, 'column_width');
  return toValidRowHeight(length) ?? COLUMN_LIST_WIDTH;
}

/**
 * The lines `agenda.summary.lines` allows a day.
 *
 * @param written - Its value
 * @returns The lines, one where it is unwritten or no number a day can have
 */
export const linesOf = (written: unknown): Types.SummaryLines =>
  SUMMARY_LINES.find((lines) => lines === toValidNumber(written, 0)) ?? 1;

/**
 * The two forms a month draws, its weeks at full width or the narrow form with a day list.
 */
export type MonthCardForm = 'wide' | 'narrow';

/**
 * A card's whole height and its cap, as the configuration resolves them for one layout and, in
 * Month, one form: `height` is `auto` or a CSS length, `max` is `none` or a CSS length.
 */
export interface CardSize {
  readonly height: string;
  readonly max: string;
}

/**
 * Resolves the whole height a card is drawn at in one layout, and its cap.
 *
 * Every layout reads `card_height` and `card_max_height`, from its block or the top level, each
 * folded to `auto` or `none` where unusable. A month's narrow form reads `narrow_card_height` and
 * `narrow_card_max_height`, each of which counts as set by being written in the `month:` block, so
 * an explicit `auto` or `none` keeps the wide value out; written as nothing or as something
 * unusable, it is unset, and the narrow form takes the wide value. `auto` is left for the
 * renderer: a month draws it at its own default and lets a narrow list grow under a cap, and the
 * other layouts at their content's height. Pure: the card's layout, a Sections row count, is
 * decided elsewhere and wins over both.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The layout drawn
 * @param form - The form a month draws; ignored by the other layouts
 * @returns The height and the cap
 */
export function resolveCardSize(
  config: Types.Config,
  view: Types.EffectiveView,
  form: MonthCardForm = 'wide',
): CardSize {
  if (view === 'month' && form === 'narrow') config = smallMonthConfig(config);
  const wide: CardSize = {
    height: toValidCardHeight(resolveViewOption(config, 'card_height', view)) ?? 'auto',
    max: toValidCardMaxHeight(resolveViewOption(config, 'card_max_height', view)) ?? 'none',
  };
  if (view !== 'month' || form === 'wide') return wide;

  const overrides = blockValues(config, view);
  const own = (
    key: 'narrow_card_height' | 'narrow_card_max_height',
    valid: (value: unknown) => string | undefined,
  ): string | undefined =>
    overrides && hasOverride(overrides, key as keyof Types.ColumnOverrides)
      ? valid((overrides as Record<string, unknown>)[key])
      : undefined;

  return {
    height: own('narrow_card_height', toValidCardHeight) ?? wide.height,
    max: own('narrow_card_max_height', toValidCardMaxHeight) ?? wide.max,
  };
}

/**
 * Whether the configuration sizes a month's card: a height other than `auto`, or a maximum other
 * than `none`, in either form, as {@link resolveCardSize} resolves them. While neither form is
 * sized a month asks a Sections dashboard for rows of its own (`Sections.cardGridOptions`); once
 * one is, it sizes itself.
 *
 * Read from what the keys resolve to rather than whether they are written, so a key at its
 * default, written or left out, and a value folded to the default as unusable, size nothing. The
 * visual editor leaves out a line set back to its default, which must not change the rows.
 *
 * @param config - Merged configuration
 * @returns `true` when either form resolves to a height or a maximum
 */
export function monthSetsCardSize(config: Types.Config): boolean {
  return (['wide', 'narrow'] as const).some((form) => {
    const { height, max } = resolveCardSize(config, 'month', form);
    return height !== 'auto' || max !== 'none';
  });
}

/**
 * The whole height a List card is drawn at while it is compact, and its cap.
 *
 * `compact_card_height` and `compact_card_max_height` as List resolves them
 * ({@link resolveEffectiveConfig}: the `list:` block's line, else the top level), each taking the
 * card's own as List resolves it ({@link resolveCardSize}) while unset. A value written as nothing,
 * or as something no card height can be, counts as unset at its level, so an unusable line in
 * `list:` falls back to the top level's: the rule hoists such a line as nothing, and the top
 * level is read again. An explicit `auto` or `none` is a value: it keeps the card's own out, as
 * Month's narrow pair does. Expanded, or in any other layout, the card's own pair applies, which
 * the caller decides.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The height and the cap the compact card is drawn at
 */
export function resolveCompactCardSize(config: Types.Config): CardSize {
  const card = resolveCardSize(config, 'list');
  const list = resolveEffectiveConfig(config, 'list');
  const own = (
    key: 'compact_card_height' | 'compact_card_max_height',
    valid: (value: unknown) => string | undefined,
  ): string | undefined => valid(list[key]) ?? valid(config[key]);

  return {
    height: own('compact_card_height', toValidCardHeight) ?? card.height,
    max: own('compact_card_max_height', toValidCardMaxHeight) ?? card.max,
  };
}

/**
 * Whether the compact heights draw the card at another size than its own: a List card outside a
 * Sections slot, whose compact pair resolves to a height or a cap the card's own pair does not.
 * Then the card can fold by its height alone, and `expand` has something to do without an event
 * or a day limit. A slot's rows win over both pairs, so in one nothing would change.
 *
 * @param config - Merged configuration
 * @param view - The layout drawn
 * @param holdsSlot - Whether a Sections dashboard gives the card a slot of its own
 * @returns `true` where compact and expanded heights differ
 */
export function compactHeightsApply(
  config: Types.Config,
  view: Types.EffectiveView,
  holdsSlot: boolean,
): boolean {
  if (holdsSlot || !viewAppliesCompactLimits(view)) return false;
  const card = resolveCardSize(config, 'list');
  const compact = resolveCompactCardSize(config);
  return compact.height !== card.height || compact.max !== card.max;
}

/**
 * Reports whether a resolved CSS length means "none".
 *
 * Accepts every zero length spelling so renderers can avoid emitting an empty element
 * that still occupies separator spacing. That matters because a separator's margins do
 * not scale with its width: a `0.0px` rule still contributes a full `day_spacing`
 * margin above and below, so a user who asked for no separator gets an invisible one
 * and the gap it would have sat in.
 *
 * The numeric part is parsed rather than pattern-matched against a single `0`, because
 * the spellings that reach here are not hand-written CSS. Unitless input is coerced to
 * pixels by {@link Config.coercePixelLength}, so an editor free-text field accepting
 * `0.0` or `-0` arrives as `0.0px` or `-0px` — both zero, neither a literal `0`.
 *
 * @param value - A resolved CSS length
 * @returns `true` when the length is zero in any unit
 */
export function isZeroLength(value: string): boolean {
  const match = /^([-+]?(?:\d*\.)?\d+)[a-z%]*$/i.exec(value.trim());
  return match !== null && Number.parseFloat(match[1]) === 0;
}

/**
 * The rule a layout drawing lanes draws between two days where the card sets none: a hairline
 * in the card's header-rule color, stronger than the line between two lanes
 * (`lane_separator_*`) and quieter than the day rule a card sets, so a day still reads across
 * a row of lanes on a card that never asked for lines. Mixed into the lanes' ground
 * (`--calendar-card-lane-paper`) rather than over it, as the header rule is, so where it crosses
 * a lane's line it covers it rather than darken.
 */
export const LANE_DAY_RULE: Readonly<{ width: string; color: string }> = {
  width: '1px',
  color: 'color-mix(in srgb, var(--primary-text-color) 18%, var(--calendar-card-lane-paper))',
};

/**
 * The rule between two days, before a week or a month rule takes its place: the card's own
 * where `day_separator_width` is written, `0px` meaning none, and where it is not, the quiet
 * {@link LANE_DAY_RULE} beside lanes and nothing elsewhere.
 *
 * @param config - Configuration resolved for the layout
 * @param lanes - Whether the layout draws lanes
 * @returns The rule, or `null` for none
 */
export function daySeparatorRule(
  config: Pick<Types.Config, 'day_separator_width' | 'day_separator_color'>,
  lanes: boolean,
): { width: string; color: string } | null {
  const width = config.day_separator_width;
  if (width === undefined) return lanes ? LANE_DAY_RULE : null;
  return isZeroLength(width) ? null : { width, color: config.day_separator_color };
}

/**
 * Whether a day's events are drawn apart from each other rather than as one block.
 *
 * `event_gap` is a CSS length, so zero in any spelling {@link isZeroLength} accepts means
 * no gap, and the renderers then emit exactly the markup they did before the option
 * existed. A negative gap means none as well. The two views would otherwise disagree about
 * it: list view draws the gap as a row, which a negative height collapses to nothing, while
 * column view draws it as a margin, which a negative value turns into events drawn over
 * each other.
 *
 * Only a leading minus is detected, the bound {@link sanitizeGutter} accepts too. A length
 * that only computes to zero, such as `calc(0px)`, counts as a gap: the events round their
 * corners as separate blocks with nothing between them.
 *
 * @param config - Configuration, already resolved for the view being drawn
 * @returns `true` when the events of a day are to be drawn with a gap between them
 */
export function hasEventGap(config: Types.Config): boolean {
  const gap = config.event_gap;
  return typeof gap === 'string' && !gap.trim().startsWith('-') && !isZeroLength(gap);
}

/**
 * Multiplies a resolved CSS length by a factor, keeping the author's unit.
 *
 * Several lengths in the card are derived from another rather than configured directly:
 * list separators sit at a multiple of `day_spacing` (a week rule a full spacing away, a
 * month rule one and a half), and the date column is 1.75× the `day_font_size` it holds,
 * through {@link scaleFontSize}, which turns a font size into a length first.
 * Computing those with `parseFloat` and re-appending `px` silently discards the unit, so
 * `day_spacing: 2em` spaced the day tables by `2em` while spacing the rules between them
 * by `2px` — the rules collapsed into the content they were meant to divide — and a `2em`
 * day number was given a `3.5px` column to sit in. A `calc()` fared worse still: it parsed
 * to `NaN` and emitted `NaNpx`, which is not a length at all.
 *
 * A simple `<number><unit>` length is scaled arithmetically so the common pixel case
 * still emits a plain `15px` rather than a `calc()` a reader has to evaluate. Anything
 * else — `calc()`, `var()`, or a unit this does not recognize — is wrapped and handed to
 * the browser, which can resolve at layout time what this cannot resolve at render time.
 * The wrap parenthesizes the operand, because `calc(1.5 * var(--x, 1em + 2px))` would
 * otherwise bind the multiplication to only the first term of a defaulted variable.
 *
 * The arithmetic is deliberately not rounded, matching what the previous pixel-only path
 * emitted for the same inputs, so pixel output is unchanged to the byte.
 *
 * @param value - A resolved CSS length
 * @param factor - Multiplier to apply
 * @returns The scaled length in the original unit, or a `calc()` expression
 */
export function scaleLength(value: string, factor: number): string {
  const trimmed = value.trim();
  const match = /^([-+]?(?:\d*\.)?\d+)([a-z%]*)$/i.exec(trimmed);

  if (match) {
    const unit = match[2] || 'px';
    return `${Number.parseFloat(match[1]) * factor}${unit}`;
  }

  return `calc(${factor} * (${trimmed}))`;
}

/**
 * The sizes CSS Fonts suggests for the absolute font-size keywords, at a 16px default.
 *
 * Measured in Chromium, four of them draw a little smaller (`xx-small` 9px, `x-small` 10px,
 * `small` 13px, `large` 18px) and none larger. A length derived from these is therefore
 * never shorter there than the text it is derived from, which is the direction that matters
 * for a box drawn around it.
 */
const ABSOLUTE_FONT_SIZE_PX: ReadonlyMap<string, number> = new Map([
  ['xx-small', (16 * 3) / 5],
  ['x-small', (16 * 3) / 4],
  ['small', (16 * 8) / 9],
  ['medium', 16],
  ['large', (16 * 6) / 5],
  ['x-large', (16 * 3) / 2],
  ['xx-large', 16 * 2],
  ['xxx-large', 16 * 3],
]);

/** A percentage anywhere in a value, with its number captured. */
const PERCENTAGE_IN_VALUE = /((?:\d*\.)?\d+(?:e[+-]?\d+)?)%/gi;

/**
 * The font-size keywords that are relative to the parent's font, by the step each takes:
 * `larger` and `smaller` the 1.2 Chromium takes, `math` none outside MathML, and the CSS-wide
 * keywords other than `initial` none either, because each leaves the day number at the size
 * it inherits.
 */
const RELATIVE_FONT_SIZE_STEP: ReadonlyMap<string, number> = new Map([
  ['larger', 1.2],
  ['smaller', 1 / 1.2],
  ['math', 1],
  ['inherit', 1],
  ['unset', 1],
  ['revert', 1],
  ['revert-layer', 1],
]);

/**
 * A font-size keyword standing as a token inside a larger value, such as the fallback of
 * `var(--size, large)`, with the character before it captured. Not part of a longer name,
 * so `--large-text` is left alone. A captured prefix rather than a lookbehind, which older
 * Safari cannot parse at all — and a regular expression it cannot parse stops the card
 * from loading.
 */
const KEYWORD_IN_VALUE = /*#__PURE__*/ new RegExp(
  `(^|[^\\w-])(${[...ABSOLUTE_FONT_SIZE_PX.keys(), ...RELATIVE_FONT_SIZE_STEP.keys(), 'initial'].join('|')})(?![\\w-])`,
  'gi',
);

/**
 * Multiplies a font size by a factor and returns a length, for a box sized from the text
 * it holds: the list view's date column is 1.75 times its day number.
 *
 * {@link scaleLength} cannot do it alone, because a font size need not be a length. It made
 * `large` into `calc(1.75 * (large))`, which no property can use, and `150%` into a `262.5%`
 * width, a share of the card rather than of the text: measured in Chromium, the first gave
 * the date column half the card and the second gave it all of it, squeezing the events
 * beside it to nothing.
 *
 * The result is read on the element whose font size the day number's is relative to: the
 * date cell, which holds it. So each kind of font size is first rewritten as a length
 * relative to that font:
 *
 * - a length is scaled as it is, in its own unit (`26px` to `45.5px`, `2em` to `3.5em`);
 * - a percentage is a share of that font, which is what `em` measures, so `150%` becomes
 *   `2.625em`;
 * - `larger` and `smaller` are a step of 1.2 from that font, which is the step Chromium
 *   takes, and `math` is that font outside MathML, as is every CSS-wide keyword but
 *   `initial`, because the day number's own style carries the option and so inherits;
 * - an absolute keyword such as `large` depends on none of it, only on the browser's default
 *   font size, which no CSS unit names (`rem` is Home Assistant's 14px root). It is taken at
 *   {@link ABSOLUTE_FONT_SIZE_PX}, and so is `initial`, which is `medium`. The result can come
 *   out a few pixels larger than in Chromium (3.5px at most, for `x-small` at 1.75 times),
 *   never smaller.
 *
 * Inside a function the same rewrites apply token by token, so a percentage anywhere in it
 * and a keyword in a `var()` fallback both become lengths calc() can multiply. A trailing
 * `!important` belongs to the font-size declaration and is dropped. What cannot be rewritten
 * is a custom property the `var()` names, because its value is not known until layout: the
 * result follows one that holds a length, and not one that holds a percentage or a keyword.
 *
 * @param value - A font size, as `toValidFontSize` leaves it
 * @param factor - Multiplier to apply
 * @returns The scaled length
 */
export function scaleFontSize(value: string, factor: number): string {
  const size = value
    .trim()
    .replace(/\s*!\s*important$/i, '')
    .trim();
  const keyword = keywordAsLength(size, factor);

  if (keyword !== undefined) {
    return keyword;
  }

  const percentage = /^\+?((?:\d*\.)?\d+(?:e[+-]?\d+)?)%$/i.exec(size);
  if (percentage) {
    // Multiplied before dividing, so `110%` gives `1.925em` rather than a binary tail.
    return `${(Number.parseFloat(percentage[1]) * factor) / 100}em`;
  }

  // A function gets the same rewrites token by token: a percentage anywhere in it, and a
  // keyword in a var() fallback, which calc() could not multiply either.
  return scaleLength(
    size
      .replace(
        PERCENTAGE_IN_VALUE,
        (_match, number: string) => `${Number.parseFloat(number) / 100}em`,
      )
      .replace(
        KEYWORD_IN_VALUE,
        (_match, before: string, word: string) => `${before}${keywordAsLength(word, 1) ?? word}`,
      ),
    factor,
  );
}

/**
 * A font-size keyword as a length relative to the font its parent's size is measured in,
 * scaled — see {@link scaleFontSize}.
 *
 * @param keyword - A value that may be a font-size keyword, in any case
 * @param factor - Multiplier to apply
 * @returns The length, or `undefined` when the value is not a keyword
 */
function keywordAsLength(keyword: string, factor: number): string | undefined {
  const word = keyword.toLowerCase();
  const absolute = ABSOLUTE_FONT_SIZE_PX.get(word === 'initial' ? 'medium' : word);

  if (absolute !== undefined) {
    return `${absolute * factor}px`;
  }

  const step = RELATIVE_FONT_SIZE_STEP.get(word);
  return step === undefined ? undefined : `${factor * step}em`;
}

//-----------------------------------------------------------------------------
// TEXT SCALE
//
// A calendar's `text_scale` multiplies the sizes its events are drawn in; see
// `rendering/text-scale.ts`. Here because it is unit-preserving length arithmetic, as
// `scaleFontSize` and `scaleLength` are, and the rendering layer parses no lengths.
//-----------------------------------------------------------------------------

/** A trailing `!important`, which belongs to the declaration rather than to the size. */
const IMPORTANT = /\s*!\s*important\s*$/i;

/**
 * The absolute font-size keywords at the sizes browsers draw them, at the 16px default:
 * measured in Chromium and WebKit, which agree on every one. `initial` is `medium`, which is
 * what it means inside a `var()` fallback; standing as the whole value it means something else
 * (see {@link scaleTextSize}).
 *
 * Not {@link ABSOLUTE_FONT_SIZE_PX}, which takes them at the sizes CSS Fonts suggests because
 * it sizes a box around text and must never come out short. Four of those are larger than
 * what is drawn (`large` is 19.2px there and 18px on screen), so `large` at 0.95 came out at
 * 18.24px: asked for smaller text, the calendar drew larger. Here the number is the text
 * itself, so it is taken at the size the reader sees.
 */
const RENDERED_KEYWORD_PX: ReadonlyMap<string, number> = new Map([
  ['xx-small', 9],
  ['x-small', 10],
  ['small', 13],
  ['medium', 16],
  ['initial', 16],
  ['large', 18],
  ['x-large', 24],
  ['xx-large', 32],
  ['xxx-large', 48],
]);

/**
 * One of those keywords standing as a token inside a larger value, such as the fallback of
 * `var(--size, large)`, with the character before it captured; not part of a longer name, so
 * `--large-text` is left alone. A captured prefix rather than a lookbehind, as for
 * {@link KEYWORD_IN_VALUE}.
 */
const RENDERED_KEYWORD_IN_VALUE = /*#__PURE__*/ new RegExp(
  `(^|[^\\w-])(${[...RENDERED_KEYWORD_PX.keys()].join('|')})(?![\\w-])`,
  'gi',
);

/**
 * The keywords every property takes. Written as a whole option, each reaches the custom
 * property rather than the font: the property is left unset there, and the rule reading it
 * takes its own fallback or, having none, the size its text inherits.
 */
const CSS_WIDE_KEYWORDS: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
]);

/**
 * Length units that measure the font of the element they are used on. An icon sized in one of
 * them inside scaled text already follows that text, so multiplying it as well would scale it
 * twice: a `1em` clock at 0.5 came out at a quarter of its text.
 */
const FONT_RELATIVE_UNITS: ReadonlySet<string> = new Set(['em', 'ex', 'ch', 'cap', 'ic', 'lh']);

/**
 * Length units that measure nothing the scale changes: absolute lengths, the root's font, the
 * viewport and the container. Every other unit in a size is left alone, the font-relative ones
 * above aside: an angle inside `sin()` or a time is no length, and multiplying it changes the
 * arithmetic rather than the size.
 */
const SCALED_UNITS: ReadonlySet<string> = new Set([
  'px',
  'cm',
  'mm',
  'q',
  'in',
  'pt',
  'pc',
  'rem',
  'rex',
  'rch',
  'rcap',
  'ric',
  'rlh',
  ...['vw', 'vh', 'vi', 'vb', 'vmin', 'vmax'].flatMap((unit) => [
    unit,
    `s${unit}`,
    `l${unit}`,
    `d${unit}`,
  ]),
  'cqw',
  'cqh',
  'cqi',
  'cqb',
  'cqmin',
  'cqmax',
]);

/**
 * A signed number with a unit, with the character before it captured so a digit inside a
 * longer word is left alone. `calc(20px + -4px)` holds two lengths, and the second one's sign
 * is part of it. A captured prefix rather than a lookbehind, which older Safari cannot parse
 * (`check:bundle` refuses one).
 */
const LENGTH_TOKEN = /(^|[^\w.-])([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)([a-z]+)(?![\w-])/gi;

/**
 * Applies `scale` to a size without its `!important`, and puts the flag back after the result,
 * where it still belongs to the declaration rather than inside a `calc()`.
 *
 * @param value - A size as the configuration holds it
 * @param scale - Rewrites the bare size
 * @returns The rewritten size, flagged as the original was
 */
function keepingPriority(value: string, scale: (bare: string) => string): string {
  const bare = value.trim().replace(IMPORTANT, '').trim();
  return IMPORTANT.test(value) ? `${scale(bare)} !important` : scale(bare);
}

/**
 * A font size multiplied by a calendar's scale.
 *
 * Lengths, percentages, `em`, the relative keywords, `calc()` and `var()` go through
 * `scaleFontSize`, which multiplies each exactly in its own terms. The absolute keywords are
 * taken at the size browsers draw them ({@link RENDERED_KEYWORD_PX}), assuming the default
 * 16px, alone or in a `var()` fallback. A CSS-wide keyword leaves the property unset, so what
 * is scaled is what the rule reading it falls back to (`unsetAs`). A `var()` naming a variable
 * that holds a keyword cannot be multiplied, and draws at the size the text inherits.
 *
 * @param value - A font size, as `toValidFontSize` leaves it
 * @param factor - The calendar's scale
 * @param unsetAs - What the size stands for where the property is left unset: the fallback of
 *   the rule reading it, or `1em` where it has none and the text inherits
 * @returns The scaled size
 */
export function scaleTextSize(value: string, factor: number, unsetAs = '1em'): string {
  return keepingPriority(value, (bare) => {
    const word = bare.toLowerCase();
    if (CSS_WIDE_KEYWORDS.has(word)) return scaleTextSize(unsetAs, factor);

    const px = RENDERED_KEYWORD_PX.get(word);
    if (px !== undefined) return `${px * factor}px`;

    return scaleFontSize(
      bare.replace(
        RENDERED_KEYWORD_IN_VALUE,
        (_match, before: string, keyword: string) =>
          `${before}${RENDERED_KEYWORD_PX.get(keyword.toLowerCase())}px`,
      ),
      factor,
    );
  });
}

/**
 * An icon size multiplied by a calendar's scale.
 *
 * Every length in it is multiplied in its own unit, sign included ({@link SCALED_UNITS}), and
 * nothing that is not a length. Where the icon is drawn inside the scaled text (`followsText`),
 * a length in a unit that measures the font ({@link FONT_RELATIVE_UNITS}) follows that text
 * already and is left as it is: `calc(1em + 2px)` at 0.5 is `calc(1em + 1px)`. Where it is
 * not, every length is multiplied. A `var()` is multiplied whole, since what it holds is not
 * known until layout; inside scaled text, one that holds an `em` length is scaled twice, which
 * is the price of not knowing.
 *
 * @param value - An icon size, as `toValidSize` leaves it
 * @param factor - The calendar's scale
 * @param followsText - Whether the icon is drawn inside the text the scale sizes
 * @returns The scaled size
 */
export function scaleIconSize(value: string, factor: number, followsText = true): string {
  return keepingPriority(value, (bare) => {
    if (/var\(/i.test(bare)) return `calc(${factor} * (${bare}))`;

    return bare.replace(LENGTH_TOKEN, (match, before: string, number: string, unit: string) => {
      const name = unit.toLowerCase();
      const scales = SCALED_UNITS.has(name) || (!followsText && FONT_RELATIVE_UNITS.has(name));
      return scales ? `${before}${Number.parseFloat(number) * factor}${unit}` : match;
    });
  });
}

//-----------------------------------------------------------------------------
// RESOLUTION
//-----------------------------------------------------------------------------

// Presence-based override test; `false` and `true` both count, `undefined` does not.
function hasOverride(overrides: Types.ColumnOverrides, key: keyof Types.ColumnOverrides): boolean {
  return (
    Object.prototype.hasOwnProperty.call(overrides, key) &&
    !inheritsInView(key, (overrides as Record<string, unknown>)[key])
  );
}

/**
 * Whether a view block's value stands for no value at all, so the view takes the card's.
 *
 * `undefined` always does. Some numbers go further, because a blank or invalid line in a view
 * block would otherwise resolve to the shipped default rather than to the card's value: a
 * view's blank `past_event_opacity` would read 60 under a card-wide 100, a blank
 * `countdown_max_days` would lift a card-wide limit for that view alone, and a blank
 * `today_date_scale` would draw today at its usual size under a card-wide 1.25, and a blank
 * `min_lane_width` would give Grid List's 112px in place of its own 56px. The resolver and the
 * editor's stored blocks both ask this, so a value the card ignores is never shown as the view's
 * own.
 *
 * @param key - Option name inside the view block
 * @param value - The block's value for it
 * @returns True when the view inherits the card's value
 */
export function inheritsInView(key: string, value: unknown): boolean {
  if (value === undefined) return true;
  if (key === 'past_event_opacity' || key === 'past_date_opacity') {
    return toValidPercentage(value) === undefined;
  }
  if (key === 'today_date_scale' || key === 'past_date_scale' || key === 'min_lane_width') {
    return toValidNumber(value, Number.MIN_VALUE) === undefined;
  }
  if (key === 'today_date_font_weight' || key === 'past_date_font_weight') {
    return toFontWeightCss(value) === undefined;
  }
  if (key === 'countdown_max_days') return toValidNumber(value, 0) === undefined;
  // A cleared color, as the editor leaves one, is the card's color rather than none.
  if (key === 'now_color') return typeof value !== 'string' || value.trim() === '';
  return false;
}

/**
 * Options whose shipped default differs in column view.
 *
 * These keys do not inherit their top-level value in column view; the column default
 * stands until the `column:` block overrides it. Every key here must also be in
 * `COLUMN_OVERRIDE_KEYS`, or the escape hatch fails validation.
 */
export const COLUMN_DEFAULT_OVERRIDES: {
  readonly [K in keyof Types.ColumnOverrides & keyof Types.Config]?: Types.Config[K];
} = {
  show_empty_days: true,
  split_multiday_events: true,
};

/**
 * Options whose shipped default differs in grid view.
 *
 * `event_background_opacity` tints compact timed blocks, whose area carries their
 * meaning more than a list row's accent line can. `show_empty_days` keeps the time axis
 * contiguous unless a user explicitly hides empty columns in `time_grid:`.
 * `show_past_events` keeps today's finished blocks on the axis instead of emptying the
 * morning as the day passes. `day_separator_width` turns on the **vertical** rules so a
 * shared axis reads as belonging to separate day columns, and `day_separator_color`
 * lightens them to the same gray the horizontal rules use. Ruled paper wants one gray,
 * and the top-level `var(--secondary-text-color)` is a text hue: it drew the verticals
 * far heavier than the horizontals, which read as a table of boxes rather than as a
 * grid. Note this is a divergent default, so a top-level color no longer reaches grid;
 * that is already true of the width beside it, and the pair now behaves alike rather than
 * applying a card-wide color to a width the card level never asked for.
 *
 * 🚨 **Vertical only.** These two used to drive three visually distinct rules — the
 * verticals between days, the rule under the date row, and the heavier one under the
 * all-day band — plus the horizontal hour rules, which took their color from
 * `day_separator_color` as well. That silently redefined an option that has meant *the
 * rule between two days* since the card shipped, and it made four rules impossible to
 * configure apart: a user widening the day rules got four heavier horizontals they never
 * asked for, and a user tinting them tinted the whole grid. The three horizontal families
 * now have their own keys — `day_header_separator_*`, `allday_band_line_*` and
 * `hour_line_*`, all in {@link TIME_GRID_DEFAULTS} — and `day_separator_width: 0` in grid
 * now removes the vertical rules and nothing else.
 *
 * 🚨 The gray is `var(--divider-color)` at **75%**, and the softening lives here —
 * in the option's own default — rather than as an `opacity` on `.grid-rules`, which is
 * where it used to be. An element opacity dims one of the two rule families and not the
 * other, and it dims a color the user supplied as well as the one the card shipped. As a
 * default it does neither, and a user writing `day_separator_color: red` gets red at full
 * strength on the rules that option still owns.
 *
 * The claim this replaces — that the two families already carried identical ink — was
 * false when it was written, and measuring is what found it. On the deployed build an hour
 * rule came back `rgb(197, 197, 197)` against `rgb(224, 224, 224)` for a vertical day rule
 * of the same color and width: 0.226 alpha against 0.12, because the slot gradient and
 * the hour gradient coincide at the shipped `slot_minutes: 60` and translucent ink
 * composites rather than merging. That doubling is fixed in `renderRules`; this halving is
 * the separate question of how heavy one rule should be, and the answer is macOS
 * Calendar's, which is lighter than a full-strength divider.
 * `progress_bar_width` fills the block:
 * column view draws the bar at 80% of a row that has no boundary of its own, where a full
 * width would read as an underline, while a grid block is a tinted box with an edge — so
 * a bar short of that edge reads as unfinished rather than as restraint.
 *
 * `day_spacing` is the column gutter here rather than vertical space between days, and
 * the list default of `10px` made every block look inset from the paper it sits on: a
 * block already clears its own column by `--calendar-card-grid-event-gap` on each side,
 * so 10px of gutter put 12px between two neighboring blocks. macOS Calendar has them
 * meet their day rule.
 *
 * `1px`, matching both the rule that sits in it and the gap a block already keeps from
 * its own column edge — one value for every piece of clear space in the grid. A rule is
 * drawn at `calc(-0.5 * (gap + width))`, i.e. centered on the column boundary, so a 1px
 * rule in a 1px gutter *exactly fills* it: the rule's trailing edge is the boundary and
 * its leading edge is where the previous column ended. That is the intended state and not
 * a near miss, and it is worth saying because it looks like one — the earlier `2px` was
 * chosen so a `0.5px` rule kept 0.75px of clear space on each side, and read literally
 * that argument now says the gutter should be 2px again.
 *
 * It does not, because what the clear space was protecting against was the rule painting
 * (at its `z-index: 1`) over something flush against a column edge, and nothing is flush:
 * `--calendar-card-grid-event-gap` insets every block 1px inside its own column, so the
 * nearest ink is a pixel away on each side whatever the gutter does. Straddling would
 * need the rule to be *wider* than the gutter, which is what `0px` did.
 *
 * Measured painted geometry, seven columns at 1600px, deviceScaleFactor 2: the first day
 * body ends at x 504.844 and the second begins at 505.844, and the rule between them
 * occupies 504.844 to 505.844 — the gutter, exactly, overhanging neither track. The
 * nearest block ink is that column's first event at 506.844, a pixel further in. So the
 * visible gap between two neighboring blocks falls from 12px at the list default, through
 * 4px at `2px`, to 3px, with the rule filling the middle pixel of it.
 *
 * `event_font_size` drops from the card-wide `14px`. A list row is the width of the card
 * and a block is one seventh of it with a lane split still possible inside that, so the
 * size that reads as comfortable in a row reads as shouting in a block — and it is the
 * clamp ladder that pays for it, since every 14px line the title takes is a line the time
 * or the location does not get. It belongs here rather than in the stylesheet precisely
 * because a user who sets their own must still win, which a hardcoded `.grid-event`
 * font-size would quietly take away from them.
 *
 * The size is not read anywhere as a number. `--calendar-card-font-size-event` carries it,
 * `.summary` and the badge scale off it in `em`, and the container rungs that reveal the
 * time and location rows are measured in pixels of BLOCK height rather than of type — so a
 * smaller title does not move a rung, it just leaves more room inside the one it is in.
 *
 * `show_location` is off. A block is read by its position and height, and a location is
 * often a full address of several lines that pushes the time out of a short meeting, so a
 * grid shows the title and the clock. The location is not lost: with
 * `event_tap_action: details` a tap opens the event's details, which show it, and
 * `time_grid: { show_location: true }` draws it in the block again.
 *
 * `min_lane_width` is 56px against List's 112px. A list's lane holds a full row of text beside its
 * neighbors, a grid's a positioned block a tap opens, whose lane the header over it names; at 56px a
 * short name fits beside its avatar there. v7's was 40px, which a card from then has written for it
 * where it draws lanes (`v8/migrate.ts` › `keepLaneWidth`).
 *
 * 🚨 `split_multiday_events` is deliberately **not** here. Grid ignores it entirely, via
 * `VIEW_SCOPE`, rather than defaulting it off — a default in this table is overridable
 * from the view's own block, so `time_grid: { split_multiday_events: true }` would imply the
 * upstream list splitter could be switched back on. The grid instead answers `never` via
 * `multidaySplitPolicy` and segments timed events in its renderer.
 */
export const TIME_GRID_DEFAULT_OVERRIDES: {
  readonly [K in keyof Types.TimeGridOverrides & keyof Types.Config]?: Types.Config[K];
} = {
  day_separator_width: '1px',
  day_separator_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
  day_spacing: '1px',
  description_color: EntityColors.ACCENT_TEXT_SENTINEL,
  event_background_opacity: 20,
  event_color: EntityColors.ACCENT_TEXT_SENTINEL,
  event_font_size: '12px',
  location_color: EntityColors.ACCENT_TEXT_SENTINEL,
  progress_bar_color: EntityColors.ACCENT_TEXT_SENTINEL,
  time_color: EntityColors.ACCENT_TEXT_SENTINEL,
  progress_bar_width: '100%',
  show_empty_days: true,
  show_location: false,
  show_past_events: true,
  // A day's slice of the hours carries positioned blocks rather than a full text list, so it can
  // be far narrower than a list's lane: as wide as a short name takes over it.
  min_lane_width: 56,
};

/**
 * Options whose shipped default differs in month view.
 *
 * `show_past_events` is on: a month shows its past days, dimmed, rather than emptying the weeks
 * behind today, as Grid keeps today's finished blocks on its axis.
 *
 * `event_gap` sets each event of a day's list apart, in the panel "+N more" opens and under a
 * narrow month's weeks, each a rounded block with its own accent bar, as a phone's day list
 * draws its events. A list card keeps List's 0px, which joins a day's events into one block
 * beside its date; a month's list holds one day under its name, with nothing beside it to join
 * against, so its events read better apart.
 *
 * The month's own text is sized from the wide month's 12px titles (`cell_event_font_size` in
 * {@link MONTH_DEFAULTS}), so a day reads as one piece: `day_font_size` 16px, a third larger than
 * the title, since a day's number sits in its cell's corner over the lines rather than alone in a
 * list's 26px date column; `weekday_font_size` 16px, as the dates under them;
 * `week_number_font_size` 13.5px in the first day's corner; and `month_font_size` 16px, so a 1st's
 * month reads at its number's size, as one label. Both forms take the first three: the narrow
 * form sets its numbers in boxes 1.75 times their size, and its day list's heading in the date's
 * size. Only the wide form draws a 1st's month.
 *
 * `vertical_line_width` is 3px, a quarter of the title: a 2px stripe beside it reads as a
 * hairline, and a fraction would not help, since Chrome draws a border's width in whole pixels.
 * It is the month's whole stripe, so the day's list and the panel draw it as well.
 */
export const MONTH_DEFAULT_OVERRIDES: {
  readonly [K in keyof Types.MonthOverrides & keyof Types.Config]?: Types.Config[K];
} = {
  day_font_size: '16px',
  weekday_font_size: '16px',
  week_number_font_size: '13.5px',
  month_font_size: '16px',
  vertical_line_width: '3px',
  event_gap: '6px',
  show_past_events: true,
};

/** Views whose defaults depart from the top level, mapped to what they substitute. */
export const DEFAULT_OVERRIDES_BY_VIEW: Readonly<
  Partial<Record<Types.EffectiveView, Readonly<Record<string, unknown>>>>
> = {
  column: COLUMN_DEFAULT_OVERRIDES,
  grid: TIME_GRID_DEFAULT_OVERRIDES,
  month: MONTH_DEFAULT_OVERRIDES,
};

//-----------------------------------------------------------------------------
// VIEW BLOCK REGISTRY
//-----------------------------------------------------------------------------

/**
 * Everything the generic resolvers need to know about one view's override block.
 *
 * Before this existed, five functions each hardcoded `'column'` and `config.column`:
 * {@link resolveViewOption}, {@link resolveEffectiveConfig}, {@link validateView},
 * {@link validateViewOverrides} and its top-level-key warning. Registering a second
 * view meant editing all five and remembering all five. Now it is one entry here, and
 * a view with no block simply has none.
 *
 * 🚨 Declared **after** the tables it references, not beside `VIEWS`. These are
 * `const` bindings, so a registry declared earlier in the file would read
 * `COLUMN_DEFAULTS` in its own temporal dead zone and throw at module load — a failure
 * that appears as the whole card failing to register, nowhere near its cause.
 */
export interface ViewBlock {
  /** The config key holding this view's block, e.g. `column` for `column: { … }`. */
  readonly blockKey: keyof Types.Config;

  /** Keys hoisted onto the effective config; each must have a top-level counterpart. */
  readonly overrideKeys: ReadonlyArray<string>;

  /** Keys that live only in the block and override nothing. */
  readonly onlyKeys: ReadonlyArray<string>;

  /** Defaults for `onlyKeys`, which have no top-level default to fall back to. */
  readonly onlyDefaults: Readonly<
    Record<string, string | number | boolean | ReadonlyArray<string>>
  >;

  /**
   * Keys of its own that only v8's shape writes there, which no line of an older card may wake: the
   * upgrade reads `onlyKeys` alone.
   */
  readonly v8Keys?: ReadonlyArray<string>;

  /** Options whose shipped default differs in this view. */
  readonly defaultOverrides: Readonly<Record<string, unknown>>;

  /** Options the view keeps at these values whatever is written ({@link MONTH_PINNED}). */
  readonly pinned?: Readonly<Record<string, unknown>>;
}

export const VIEW_BLOCKS: Readonly<Partial<Record<Types.EffectiveView, ViewBlock>>> = {
  list: {
    blockKey: 'list',
    overrideKeys: LIST_OVERRIDE_KEYS,
    onlyKeys: LIST_ONLY_KEYS,
    v8Keys: [...COLUMN_LIST_KEYS, ...AGENDA_KEYS],
    onlyDefaults: {},
    // Empty by definition, not by omission. A divergent default is a view disagreeing
    // with the shipped card-level value, and the card-level values *are* list's — every
    // `DEFAULT_CONFIG` entry was written for the only view that existed when it landed.
    defaultOverrides: {},
  },
  column: {
    blockKey: 'column',
    overrideKeys: COLUMN_OVERRIDE_KEYS,
    onlyKeys: COLUMN_ONLY_KEYS,
    v8Keys: [...COLUMN_V8_KEYS, ...AGENDA_KEYS],
    onlyDefaults: COLUMN_DEFAULTS,
    defaultOverrides: COLUMN_DEFAULT_OVERRIDES,
  },
  grid: {
    blockKey: 'time_grid',
    overrideKeys: TIME_GRID_OVERRIDE_KEYS,
    onlyKeys: TIME_GRID_ONLY_KEYS,
    onlyDefaults: TIME_GRID_DEFAULTS,
    defaultOverrides: TIME_GRID_DEFAULT_OVERRIDES,
  },
  month: {
    blockKey: 'month',
    overrideKeys: MONTH_OVERRIDE_KEYS,
    onlyKeys: MONTH_ONLY_KEYS,
    onlyDefaults: MONTH_DEFAULTS,
    defaultOverrides: MONTH_DEFAULT_OVERRIDES,
    pinned: MONTH_PINNED,
  },
};

/**
 * Whether a view keeps an option at a fixed value whatever is written, at the top level, in its
 * block or on a calendar ({@link MONTH_PINNED}).
 *
 * @param view - The view drawn
 * @param key - The option
 * @returns True where the view pins it
 */
export function isPinned(view: Types.EffectiveView, key: string): boolean {
  const pinned = VIEW_BLOCKS[view]?.pinned;
  return !!pinned && Object.prototype.hasOwnProperty.call(pinned, key);
}

/**
 * The block a view reads its overrides from, or `undefined` when it has none.
 *
 * @param view - View to look up
 * @returns That view's registry entry
 */
export function viewBlockFor(view: Types.EffectiveView): ViewBlock | undefined {
  return VIEW_BLOCKS[view];
}

/**
 * Which config key holds each view's override block.
 *
 * Derived from {@link VIEW_BLOCKS} rather than written out again, so a view cannot be
 * registered in one and missed in the other. The editor reads this to decide which
 * panels grow an exceptions row.
 */
export const OVERRIDE_BLOCK_BY_VIEW: Readonly<
  Partial<Record<Types.EffectiveView, keyof Types.Config>>
> = Object.fromEntries(
  Object.entries(VIEW_BLOCKS).map(([view, block]) => [view, block.blockKey]),
) as Readonly<Partial<Record<Types.EffectiveView, keyof Types.Config>>>;

/**
 * Every key that exists only inside a view block, with no top-level counterpart.
 *
 * Derived from {@link VIEW_BLOCKS} rather than written out, so a view registered with new
 * `onlyKeys` is covered the day it lands. Read by {@link appliesToSharedBase}, which must
 * refuse these: they have no top level to be set at, so offering one on the shared base
 * would write a key nothing reads.
 */
const BLOCK_ONLY_KEYS: ReadonlySet<string> = new Set(
  Object.values(VIEW_BLOCKS).flatMap(({ onlyKeys, v8Keys = [] }) => [...onlyKeys, ...v8Keys]),
);

/**
 * Whether an option lives in a view's own block alone, with no top-level counterpart.
 *
 * @param key - The option
 * @param view - The view
 * @returns `true` for one of the block's own
 */
export function isBlockOnly(key: string, view: Types.EffectiveView): boolean {
  const block = VIEW_BLOCKS[view];
  return !!block && (block.onlyKeys.includes(key) || !!block.v8Keys?.includes(key));
}

/**
 * Where an edit to an option belongs when the editor is configuring a given view.
 *
 * `block` means the value is written into that view's own block (`column:` or
 * `time_grid:`); `top-level` means it is written at the card level, where every view
 * that does not override it will read it.
 */
export type ConfigRoute = 'block' | 'top-level';

/**
 * Which route an option takes when edited while configuring a view.
 *
 * Controls route to the view being configured, independently of the displayed layout.
 *
 * Derived from {@link VIEW_BLOCKS}, so keys route through the same registry the renderers
 * read. Applicability filtering separately withholds controls that a view cannot use.
 *
 * List writes its own block too. Card-wide keys stay at the top level in every view;
 * the shared workspace bypasses this resolver and writes all of its values at root.
 *
 * @param key - Config key being edited
 * @param view - View the editor is currently configuring
 * @returns Where the write belongs
 */
export function routeForKey(key: string, view: Types.EffectiveView): ConfigRoute {
  const block = VIEW_BLOCKS[view];

  if (!block) {
    return 'top-level';
  }

  return block.overrideKeys.includes(key) || isBlockOnly(key, view) ? 'block' : 'top-level';
}

/**
 * The raw, unvalidated contents of a view's block on a given config.
 *
 * @param config - Merged configuration
 * @param view - View currently being rendered
 * @returns The block object, or `undefined` when absent or not an object
 */
function blockValues(
  config: Types.Config,
  view: Types.EffectiveView,
): Types.ColumnOverrides | Types.TimeGridOverrides | undefined {
  const block = VIEW_BLOCKS[view];

  if (!block) {
    return undefined;
  }

  const values = config[block.blockKey];

  return values && typeof values === 'object'
    ? (values as Types.ColumnOverrides | Types.TimeGridOverrides)
    : undefined;
}

/**
 * Whether a view substitutes its own default for an option.
 *
 * @param key - Config key to test
 * @param view - View the card is configured to render
 * @returns `true` when the view ignores the top-level value until the block overrides it
 */
export function hasDivergentDefault(key: string, view: Types.EffectiveView): boolean {
  const defaults = DEFAULT_OVERRIDES_BY_VIEW[view];
  return defaults !== undefined && Object.prototype.hasOwnProperty.call(defaults, key);
}

/**
 * Whether compact-mode limits apply in the given view.
 *
 * Compact limits trim the tail of a vertical list. Column and grid views instead keep
 * every day present: deleting rightmost columns would hide days without changing the
 * card's height, and capping events across a time grid would empty later day columns.
 *
 * @param view - View currently being rendered
 * @returns `true` when `compact_*` keys should be honored
 */
export function viewAppliesCompactLimits(view: Types.EffectiveView): boolean {
  return view === 'list';
}

/**
 * How the shared event processor should handle multi-day splitting for the view.
 *
 * List and column both inherit: the card-level option decides, and a per-calendar value
 * beats it. What separates them is the *default* — column's is `true`, because a column
 * is a claim about one day and an unsplit event would leave every later column it spans
 * blank. That is a default, not a lock; `column: { split_multiday_events: false }` has
 * always been able to turn it off card-wide, and a per-calendar value can now do the
 * same for one calendar.
 *
 * Grid, month and year view return `never`: grouping uses Grid's daily coverage instead of the List
 * splitter, which would rewrite the middle day of a timed event as all-day data. A month draws
 * its all-day and multi-day events as bars across their days, as Grid's banners are.
 *
 * @param view - View currently being rendered
 * @returns Split policy for the shared event processor
 */
export type MultidaySplitPolicy = 'inherit' | 'never';

export function multidaySplitPolicy(view: Types.EffectiveView): MultidaySplitPolicy {
  switch (view) {
    case 'grid':
    case 'month':
    case 'year':
      return 'never';
    case 'column':
    case 'list':
      return 'inherit';
  }
}

/**
 * The root CSS class that selects a view's layout rules, or `''` for the default.
 *
 * List view is the unclassed default: its rules are written unqualified and every other
 * view opts out of them by adding a class. That is why this returns an empty string
 * rather than a `list-view` class. The switch keeps future views explicit.
 *
 * @param view - View currently being rendered
 * @returns The layout class name, or `''` when the view uses the unclassed default
 */
export function viewCssClass(view: Types.EffectiveView): string {
  switch (view) {
    case 'column':
      return 'column-view';
    case 'grid':
      return 'grid-view';
    case 'month':
      return 'month-view';
    case 'year':
      return 'year-view';
    case 'list':
      return '';
  }
}

/**
 * Resolves the effective value of one option for the view being rendered: the value
 * {@link resolveEffectiveConfig} gives it, which is the rule's one implementation.
 *
 * 🚨 Read through the bulk form on purpose, not beside it. This used to apply the same
 * precedence on its own, per key, and the two parted wherever one of them was changed
 * alone: it honored a key the view does not hoist, written into the view's block (Month's
 * `days_to_show`, List's `multiday_banners`), which the card ignores, and returned a
 * top level nobody normalized raw where the card reads it normalized. Neither reached the
 * screen, because the card renders through the bulk form, but each was a second answer to
 * "what does this view use", waiting for a caller to trust it. Reading the bulk form makes
 * the answer the card draws the only one there is, and its memo makes a read after the
 * first a lookup.
 *
 * The active view is supplied rather than read from `config.view`, because a requested
 * column view may be rendering the list fallback.
 *
 * @param config - Merged configuration, defaults already applied
 * @param key - Option to resolve
 * @param effectiveView - View currently being rendered
 * @returns The value that applies in that view
 */
export function resolveViewOption<K extends keyof Types.ColumnOverrides & keyof Types.Config>(
  config: Types.Config,
  key: K,
  effectiveView: Types.EffectiveView,
): Types.Config[K] {
  return resolveEffectiveConfig(config, effectiveView)[key];
}

/**
 * Applies a view's override block to a configuration, once, for the view being rendered.
 *
 * This is where the precedence between a view and the top level lives, and the only place:
 * {@link resolveViewOption} reads its answer from here, and the editor's {@link
 * inheritedViewValue} the same rule without the block. An option takes, in order:
 *
 * 1. the value the view keeps fixed ({@link MONTH_PINNED}), whatever is written;
 * 2. the view block's own value, where the view hoists the option (its `overrideKeys`) and
 *    the value does not stand for no value ({@link inheritsInView}), coerced as a top-level
 *    value would be (`coercePixelLength`);
 * 3. the view's divergent default ({@link DEFAULT_OVERRIDES_BY_VIEW}), a `false` included;
 * 4. the top level.
 *
 * So a key the view does not hoist takes the top level whatever its block says, as the
 * renderers read it. `weather` is the view's own (`resolveViewWeather`). Wherever anything
 * applies, the numeric options are then normalized on the merged object, so a quoted number
 * reads the same in a block as at the root; where nothing does, the configuration itself
 * comes back ({@link computeEffectiveConfig}).
 *
 * This bulk form avoids threading the effective view through every renderer that reads
 * `Types.Config`. Its `onlyKeys` stay in the block for {@link resolveColumnOption}. The
 * block itself remains on the returned object because downstream view-only resolution
 * still needs it.
 *
 * 🚨 Remembered per configuration object and view (`Helpers.memoizeByIdentity`), because
 * {@link resolveViewOption} reads its answer from here and the editor asks for options thousands
 * of times while it builds one page with every setting shown. That makes two promises, which the
 * whole test suite holds the card and the editor to by freezing what is remembered
 * (`tests/setup/freeze-remembered.ts`): a configuration is never changed once it has been
 * resolved, and what this returns is never changed by whoever receives it. Build a new object
 * instead, as every caller does.
 *
 * @param config - Merged configuration, defaults already applied
 * @param effectiveView - View currently being rendered
 * @returns The configuration as it applies in that view
 */
export function resolveEffectiveConfig(
  config: Types.Config,
  effectiveView: Types.EffectiveView,
): Types.Config {
  return effectiveConfigs(config, effectiveView);
}

/**
 * What a view lays over the top level: its divergent defaults, then its block's own values for
 * the options it hoists, then `own`, what the view resolves by a rule of its own, then what it
 * keeps fixed. Steps 1 to 3 of {@link resolveEffectiveConfig}'s rule; any key it leaves out takes
 * the top level.
 *
 * @param block - The view's registry entry
 * @param overrides - Its block as written, or `undefined` for none
 * @param own - Values the view resolves itself, laid before the fixed ones
 * @returns The layer, a new object
 */
function viewLayer(
  block: ViewBlock,
  overrides: Types.ColumnOverrides | Types.TimeGridOverrides | undefined,
  own: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  // Seeded first, so an explicit block value overwrites the view default and a card
  // carrying no block at all still receives the divergent defaults.
  const layer: Record<string, unknown> = { ...block.defaultOverrides };

  if (overrides) {
    for (const key of block.overrideKeys) {
      const typedKey = key as keyof Types.ColumnOverrides;

      if (hasOverride(overrides, typedKey)) {
        layer[key] = coercePixelLength(key as keyof Types.Config, overrides[typedKey]);
      }
    }
  }

  Object.assign(layer, own);

  // Last, so neither the top level nor the block can move what the view keeps fixed.
  if (block.pinned) Object.assign(layer, block.pinned);

  return layer;
}

/**
 * {@link resolveEffectiveConfig}, computed.
 *
 * @param config - Merged configuration, defaults already applied
 * @param effectiveView - View currently being rendered
 * @returns The configuration as it applies in that view
 */
function computeEffectiveConfig(
  config: Types.Config,
  effectiveView: Types.EffectiveView,
): Types.Config {
  const block = VIEW_BLOCKS[effectiveView];

  if (!block) {
    return config;
  }

  // Only where it differs, so a card whose weather every view reads alike keeps its identity.
  const weather = resolveViewWeather(config, effectiveView);
  const applied = viewLayer(
    block,
    blockValues(config, effectiveView),
    weather !== config.weather ? { weather } : {},
  );

  // Identity on the no-op path. List's block has no divergent defaults, so an unpopulated
  // `list:` leaves nothing to apply — and the card memoizes on configuration identity and
  // hands the result to caches that compare by reference. A fresh equal object would still
  // render correctly and quietly turn every one of those comparisons into a miss.
  return Object.keys(applied).length === 0
    ? config
    : normalizeNumericOptions({ ...config, ...applied } as Types.Config);
}

const effectiveConfigs = Helpers.memoizeByIdentity(computeEffectiveConfig);

/**
 * What a view takes for an option where its block holds no line for it, as written: what it keeps
 * fixed, else its divergent default, else the top level. {@link resolveEffectiveConfig}'s rule
 * without its step 2, and before the numeric options are normalized, for the editor, which judges
 * whether a block's line does anything by comparing what it would inherit with what it holds,
 * each normalized its own way (`value.ts` › `stripBlockDefaults`).
 *
 * @param config - Merged configuration
 * @param key - The option
 * @param view - The view whose block is being judged
 * @returns What the view uses without its own line
 */
export function inheritedViewValue(
  config: Readonly<Types.Config>,
  key: string,
  view: Types.EffectiveView,
): unknown {
  const block = VIEW_BLOCKS[view];
  const layer = block === undefined ? {} : viewLayer(block, undefined);
  return Helpers.hasOwn(layer, key)
    ? layer[key]
    : (config as unknown as Record<string, unknown>)[key];
}

//-----------------------------------------------------------------------------
// WEATHER
//-----------------------------------------------------------------------------

/** The weather a view's block starts from: off, with the shipped details of each part. */
export const LAYOUT_WEATHER_BASE: Readonly<Types.WeatherPresentationConfig> = {
  date: DEFAULT_CONFIG.weather?.date,
  event: DEFAULT_CONFIG.weather?.event,
  position: 'none',
};

/**
 * Which layouts read an option of a layout's own `weather:`, by its path there, where not every
 * layout that draws that part does. An absent path is read wherever its part is drawn.
 *
 * Columns and Grid always give an event's forecast a line of its own, which List does only when
 * asked, and Month keeps it beside the title. Written into another layout's block, `own_line`
 * does nothing, and the editor offers it nowhere else.
 */
export const WEATHER_OPTION_SCOPE: Readonly<Record<string, ReadonlySet<Types.EffectiveView>>> = {
  'event.own_line': new Set<Types.EffectiveView>(['list']),
};

/**
 * Whether a layout reads an option of its own `weather:` ({@link WEATHER_OPTION_SCOPE}).
 *
 * @param path - The option's path under `weather`, such as `event.own_line`
 * @param view - The layout
 * @returns `true` unless its scope leaves the layout out
 */
export function readsWeatherOption(path: string, view: Types.EffectiveView): boolean {
  return WEATHER_OPTION_SCOPE[path]?.has(view) ?? true;
}

/** The last answers of {@link resolveViewWeather}, by configuration, then by view. */
const viewWeathers = new WeakMap<
  object,
  Map<string, { inputs: readonly unknown[]; weather: Types.WeatherConfig }>
>();

/**
 * A view's weather, with the entity it draws from: the one `weather` every renderer reads off the
 * configuration resolved for that view (`resolveEffectiveConfig`).
 *
 * - A card whose top-level `weather:` names an entity holds its weather as written before v6
 *   (`readsWeatherAsBefore`): every view keeps that block, the same object, as it always has, so
 *   List, Columns and Grid draw it and the editor reads it as before. Month draws none of it,
 *   which the card decides where it draws (`drawnViewWeather`). The views' own `weather:` blocks
 *   and `weather_entity` are ignored (`validateWeather` says so).
 * - Any other card draws from `weather_entity`, and each view as its own block's `weather:`
 *   says, over every part's shipped details with the position `none`: a view without one draws
 *   none. A block's `entity` is ignored, so the entity is the card's whatever a view says.
 *   Month draws the forecast beside events only (`monthWeatherPosition`).
 * - A card with no entity at all draws no weather in any view, and keeps its `weather` as is.
 *
 * A block's lengths are coerced and folded as the top-level block's are, under the same option
 * paths (`weather.event.icon_size`), so a quoted number in a view's block works as it does at the
 * top level. Remembered per configuration and view, so the same inputs give the same object.
 *
 * Takes the unresolved card configuration. Resolving a resolved one gives the same weather: the
 * view's weather is marked (`markResolvedWeather`), so it never reads as the block written before
 * v6, though it names its entity.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - View drawing it
 * @returns The view's weather, or the configuration's own `weather` where nothing differs
 */
export function resolveViewWeather(
  config: Types.Config,
  view: Types.EffectiveView,
): Types.WeatherConfig | undefined {
  if (readsWeatherAsBefore(config)) return config.weather;

  const entity = weatherEntityOf(config);
  if (entity === undefined) return config.weather;

  const own = blockValues(config, view)?.weather;
  return remembered(config, view, [config.weather, own, entity], () =>
    markResolvedWeather(layoutWeatherOf(own, view, entity)),
  );
}

/**
 * How a view draws the forecast, whatever entity the card names: what the editor shows on a
 * layout's Weather page, entity or not. Its own `weather:` block over every part's shipped details
 * with the position `none`; or, while the weather written before v6 decides every view's, that
 * block, with Month off (`drawnViewWeather`).
 *
 * @param config - Merged configuration, defaults already applied, or one resolved for a view
 * @param view - The view
 * @returns The view's weather, without an entity
 */
export function layoutWeather(
  config: Types.Config,
  view: Types.EffectiveView,
): Types.WeatherPresentationConfig {
  const presentation: Types.WeatherConfig = readsWeatherAsBefore(config)
    ? view === 'month'
      ? layoutWeatherOf(undefined, view, undefined)
      : (mergeConfig(
          (DEFAULT_CONFIG.weather ?? {}) as Record<string, unknown>,
          config.weather as Record<string, unknown>,
        ) as Types.WeatherConfig)
    : layoutWeatherOf(blockValues(config, view)?.weather, view, undefined);
  delete presentation.entity;
  return presentation;
}

/**
 * Whether a layout shows the forecast beside its events, which is what a calendar's own
 * `show_weather` can take away there: what the editor asks in the scope a calendar's page is open
 * in. All Layouts, which draws no weather of its own, never does.
 *
 * @param config - Merged configuration, or one resolved for the view
 * @param view - The layout, or none for All Layouts
 * @returns Whether it does
 */
export function showsEventWeatherIn(
  config: Types.Config,
  view: Types.EffectiveView | undefined,
): boolean {
  if (view === undefined) return false;
  return showsEventWeather({ ...layoutWeather(config, view), entity: weatherEntityOf(config) });
}

/**
 * A view block's `weather:` over the layout base, its lengths coerced as the top level's are.
 *
 * @param own - The block's `weather:`, as written
 * @param view - The view, whose Month draws beside events only
 * @param entity - The entity to name, or none
 * @returns The weather
 */
function layoutWeatherOf(
  own: unknown,
  view: Types.EffectiveView,
  entity: string | undefined,
): Types.WeatherConfig {
  const written: Record<string, unknown> = Helpers.isConfigBlock(own) ? { ...own } : {};
  delete written.entity;
  const presentation = mergeConfig(
    LAYOUT_WEATHER_BASE as Record<string, unknown>,
    written,
  ) as Types.WeatherPresentationConfig;
  // A blank or cleared position is none here, where the top-level block's meant `date`.
  const positionWritten = presentation.position as unknown;
  const stated =
    typeof positionWritten === 'string' && positionWritten !== '' ? presentation.position : 'none';
  const position = view === 'month' ? monthWeatherPosition(stated) : stated;
  return normalizeLengthOptions({
    weather: { ...presentation, position, entity },
  } as Types.Config).weather as Types.WeatherConfig;
}

/**
 * The weather a view draws: its own (`resolveViewWeather`), except Month's from weather written
 * before v6, which is none. Month never drew that block, and a card converted from it starts with
 * Month off, so the two agree.
 *
 * Decided here rather than in `resolveEffectiveConfig`, which the editor reads to show what each
 * layout's settings hold: its weather pages edit that block as one, for every layout.
 *
 * @param config - Merged configuration, defaults already applied, never resolved for a view
 * @param view - View drawing it
 * @returns The weather the view draws
 */
export function drawnViewWeather(
  config: Types.Config,
  view: Types.EffectiveView,
): Types.WeatherConfig | undefined {
  const weather = resolveViewWeather(config, view);
  if (view !== 'month' || !readsWeatherAsBefore(config)) return weather;
  return remembered(config, 'month-drawn', [weather], () => ({ ...weather, position: 'none' }));
}

/**
 * A weather resolved once per configuration and key, again only where an input has changed.
 *
 * @param config - The configuration it belongs to
 * @param key - A view, or another name for a second answer per configuration
 * @param inputs - What it was resolved from, compared by identity
 * @param resolve - Resolves it
 * @returns The same object for the same inputs
 */
function remembered(
  config: Types.Config,
  key: string,
  inputs: readonly unknown[],
  resolve: () => Types.WeatherConfig,
): Types.WeatherConfig {
  const known = viewWeathers.get(config)?.get(key);
  if (known && known.inputs.every((input, index) => input === inputs[index])) {
    return known.weather;
  }
  const weather = resolve();
  const byKey = viewWeathers.get(config) ?? new Map();
  byKey.set(key, { inputs, weather });
  viewWeathers.set(config, byKey);
  return weather;
}

/**
 * The forecasts the card subscribes to: every one a view it can show needs, together, so
 * switching views, falling back to the list on a narrow screen and paging never subscribe again.
 * The same idea as `loadedDaysToShow`, which loads every view's days at once.
 *
 * The views are the ones the card can show (`reachableViews`), or every view in the editor's
 * preview, which draws the layout being edited in place of the one the card opens in
 * (`ScopePreview`), on the same card, and must not subscribe again for each.
 *
 * @param config - Merged configuration, defaults already applied, never resolved for a view
 * @param everyView - Whether to count every view rather than the reachable ones
 * @returns The forecast types, daily first; empty for none
 */
export function weatherForecastTypes(
  config: Types.Config,
  everyView = false,
): Array<'daily' | 'hourly'> {
  // Year draws no weather, but a day opened over it is Grid's.
  const views = everyView
    ? VIEWS
    : reachableViews(config).map((view) => (view === 'year' ? 'grid' : view));
  const types = new Set(
    views.flatMap((view) => getRequiredForecastTypes(drawnViewWeather(config, view))),
  );
  return (['daily', 'hourly'] as const).filter((type) => types.has(type));
}

//-----------------------------------------------------------------------------
// VALIDATION
//-----------------------------------------------------------------------------

/**
 * Coerces `view` to a member of its declared union, warning when it was not one.
 *
 * Coerces rather than only warning so downstream code can rely on `config.view`
 * matching `Types.EffectiveView`. Never throws; a bad value falls back to list view.
 *
 * @param config - Merged configuration, mutated in place when `view` is not valid
 */
export function validateView(config: Types.Config): void {
  const view = config.view as unknown;

  if (DRAWN_VIEWS.includes(view as Types.EffectiveView)) {
    return;
  }

  // Built from VIEWS rather than written out, so registering a view cannot leave the
  // diagnostic naming the old set — which would tell a user their correct value is
  // unrecognized while the card silently rendered it.
  const expected = VIEWS.map((name) => `"${name}"`).join(' or ');

  Logger.warn(
    `Ignoring "view: ${JSON.stringify(view)}": not a recognized view. ` +
      `Expected ${expected}. Falling back to "list".`,
  );

  config.view = 'list';
}

/**
 * Reports options inside any view's override block that will not take effect.
 *
 * Called once per `setConfig`. It never throws or mutates; unusable options are
 * ignored and logged in development builds.
 *
 * Iterates {@link VIEW_BLOCKS} rather than reading `config.column` directly, so a newly
 * registered view is validated by existing.
 *
 * The export keeps its column-era name because six modules and four test files import
 * it; renaming would be a large diff for no behavioral gain.
 *
 * @param config - Merged configuration to inspect
 * @param prefix - What its paths start with, `overlay.` for that block
 */
export function validateColumnOverrides(config: Types.Config, prefix = ''): void {
  for (const finding of findMisplacedOptions(config as unknown as Record<string, unknown>)) {
    if (finding.kind === 'calendar' && finding.from === null) {
      warnAboutMisplacedOption(finding, prefix);
    }
  }
  for (const view of Object.keys(VIEW_BLOCKS) as Types.EffectiveView[]) {
    validateViewOverrides(config, view, prefix);
  }
  validateWeather(config, prefix);
}

/**
 * Reports weather options the card ignores where they are written, and unusable lengths in a
 * view's own `weather:`. A view block's `weather:` beside a top-level block that names an entity
 * is reported with the other misplaced options (`misplacedInBlock`).
 *
 * @param config - Merged configuration to inspect
 * @param prefix - What its paths start with, `overlay.` for that block
 */
export function validateWeather(config: Types.Config, prefix = ''): void {
  const raw = config as unknown as Record<string, unknown>;

  if (readsWeatherAsBefore(config)) {
    if (raw.weather_entity !== undefined) {
      Logger.warn(
        'Ignoring "weather_entity": the top-level "weather:" names an entity, so it is the ' +
          "weather as written before v6 and decides every layout's. Remove its entity to use " +
          '"weather_entity" and each layout\'s own "weather:".',
      );
    }
    return;
  }

  if (
    weatherEntityOf(config) !== undefined &&
    Helpers.isConfigBlock(config.weather) &&
    !deepEqualPlain(config.weather, DEFAULT_CONFIG.weather)
  ) {
    Logger.warn(
      'Ignoring the top-level "weather:" options: without an entity of its own it no longer ' +
        'sets the weather. Set it in each layout\'s "weather:" instead.',
    );
  }

  for (const block of Object.values(VIEW_BLOCKS)) {
    const values = config[block.blockKey];
    if (Helpers.isConfigBlock(values)) {
      validateBlockWeather(
        (values as Record<string, unknown>).weather,
        `${prefix}${block.blockKey}.weather`,
      );
    }
  }
}

/**
 * Reports what a layout's own `weather:` gets wrong.
 *
 * @param weather - The block as written
 * @param where - Its path
 */
export function validateBlockWeather(weather: unknown, where: string): void {
  if (weather === undefined || weather === null) return;
  if (!Helpers.isConfigBlock(weather)) {
    Logger.warn(`Ignoring "${where}": expected an object of weather options.`);
    return;
  }
  if (Helpers.hasOwn(weather, 'entity')) {
    Logger.warn(
      `Ignoring "${where}.entity": every layout draws from one weather entity. ` +
        'Set it as "weather_entity" at the top level.',
    );
  }
  for (const key of FOLDED_OPTIONS) {
    if (!key.startsWith('weather.')) continue;
    const path = key.slice('weather.'.length);
    const value = path
      .split('.')
      .reduce<unknown>(
        (level, step) => (Helpers.isConfigBlock(level) ? level[step] : undefined),
        weather,
      );
    if (value !== undefined) validateFoldedLength(key, value, `${where}.${path}`);
  }
}

/**
 * Whether two plain values are equal, key by key; enough for comparing a merged block with its
 * defaults.
 *
 * @param a - One value
 * @param b - The other
 * @returns Whether they hold the same values
 */
function deepEqualPlain(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!Helpers.isConfigBlock(a) || !Helpers.isConfigBlock(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => deepEqualPlain(left[key], right[key]));
}

/**
 * Reports unusable options inside one view's override block.
 *
 * @param config - Merged configuration to inspect
 * @param view - View whose block to check
 * @param prefix - What its paths start with
 */
function validateViewOverrides(
  config: Types.Config,
  view: Types.EffectiveView,
  prefix: string,
): void {
  const block = VIEW_BLOCKS[view];

  if (!block) {
    return;
  }

  // Must run before the early return, or view-only keys written at the top level with
  // no block present at all would be skipped.
  warnAboutTopLevelOnlyKeys(config, block, prefix);

  const overrides = blockValues(config, view);

  if (!overrides) {
    return;
  }

  validateBlockValues(overrides as Record<string, unknown>, block, `${prefix}${block.blockKey}`);

  for (const finding of misplacedInBlock(config as unknown as Record<string, unknown>, block)) {
    warnAboutMisplacedOption(finding, prefix);
  }
}

/**
 * Reports the values a view can't use in a block of its own.
 *
 * @param values - The block as written
 * @param block - Registry entry for the view that reads it
 * @param where - Its path
 */
export function validateBlockValues(
  values: Readonly<Record<string, unknown>>,
  block: ViewBlock,
  where: string,
): void {
  const ownKeys = new Set<string>([...block.overrideKeys, ...block.onlyKeys]);

  validatePastEventOpacity(values.past_event_opacity, `${where}.past_event_opacity`);

  for (const key of FOLDED_OPTIONS) {
    if (ownKeys.has(key)) {
      validateFoldedLength(
        key,
        values[key],
        `${where}.${key}`,
        // A block's own option folds to the block's default, which the top level does not hold.
        block.onlyKeys.includes(key) ? block.onlyDefaults[key] : undefined,
      );
    }
  }

  for (const key of WEEK_MARK_COLOR_OPTIONS) {
    if (ownKeys.has(key)) validateWeekMarkColor(values[key], `${where}.${key}`);
  }
}

/**
 * Reports view-only options mistakenly written at the top level.
 *
 * Without this, an invalid `column.foo` gets a tailored diagnostic while a misplaced
 * `day_header_gap: 32px` is silently inert.
 *
 * @param config - Merged configuration to inspect
 * @param block - Registry entry for the view whose keys to check
 * @param prefix - What its paths start with
 */
function warnAboutTopLevelOnlyKeys(config: Types.Config, block: ViewBlock, prefix: string): void {
  for (const key of block.onlyKeys) {
    if (Object.prototype.hasOwnProperty.call(config, key)) {
      warnAboutMisplacedOption(
        { kind: 'view-only', key, from: null, to: [block.blockKey] },
        prefix,
      );
    }
  }
}

//-----------------------------------------------------------------------------
// MISPLACED OPTIONS
//-----------------------------------------------------------------------------

/**
 * Why an option is ignored where it is written.
 *
 * - `fetch-time`: in a view block, but it decides which events are loaded, so every view
 *   shares it.
 * - `card-wide`: in a view block, but it is a top-level option that view cannot override.
 * - `no-effect`: in a view block, and a top-level option that view ignores there too
 *   (`VIEW_SCOPE`), so there is nowhere it would work for that view.
 * - `wrong-view`: in a view block, but it belongs to another view's block.
 * - `view-only`: at the top level, but it exists only inside a view's block.
 * - `calendar`: in a view block or at the top level, but it is an option of one calendar, set
 *   under `entities:`.
 * - `unknown`: in a view block, and no view or top level knows it.
 */
export type MisplacedKind =
  'fetch-time' | 'card-wide' | 'no-effect' | 'wrong-view' | 'view-only' | 'calendar' | 'unknown';

/**
 * One option written where the card ignores it.
 *
 * Places are view-block keys (`list`, `column`, `time_grid`), or `null` for the top level.
 */
export interface MisplacedOption {
  readonly kind: MisplacedKind;
  readonly key: string;
  /** Where it is written. */
  readonly from: string | null;
  /**
   * Where it belongs, in registry order; empty when nowhere would read it.
   *
   * A List-only option is pointed at `list:` alone, though List also reads it at the top
   * level: there it reads as a whole-card setting, the very shape the v5 migration moves into
   * `list:`, and moving it there from another layout's block would only trade one misreading for
   * another.
   */
  readonly to: ReadonlyArray<string | null>;
}

/**
 * Every view-block key that owns an option, in registry order.
 *
 * @param key - Option name
 * @returns The block keys whose override or view-only keys include it
 */
function blocksOwning(key: string): string[] {
  return Object.values(VIEW_BLOCKS)
    .filter((block) => block.overrideKeys.includes(key) || block.onlyKeys.includes(key))
    .map((block) => block.blockKey as string);
}

let calendarOnlyKeys: ReadonlySet<string> | undefined;

/**
 * The options a calendar takes under `entities:` that the card does not take anywhere else,
 * such as `name`, `show_in_legend` or `allowlist`.
 *
 * Read off `normalizeEntities`' own projection rather than listed here: that projection is held
 * to every `EntityConfig` member by `tsc`, so a calendar option added later is known here the day
 * it lands. An option a calendar and the card both take, such as `show_location`, is not one of
 * these. Built on first use, after both modules have loaded.
 *
 * @returns The calendar-only option names
 */
function calendarOnlyKeySet(): ReadonlySet<string> {
  if (calendarOnlyKeys === undefined) {
    const projected = normalizeEntities([{ entity: 'calendar.probe' }])[0] ?? {};
    calendarOnlyKeys = new Set(
      Object.keys(projected).filter(
        (key) => key !== 'entity' && !Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key),
      ),
    );
  }
  return calendarOnlyKeys;
}

/**
 * The view a block key belongs to: `time_grid` is Grid's.
 *
 * @param blockKey - A view block's key
 * @returns Its view
 */
function viewOfBlock(blockKey: string): Types.EffectiveView {
  return (Object.keys(VIEW_BLOCKS) as Types.EffectiveView[]).find(
    (view) => VIEW_BLOCKS[view]?.blockKey === blockKey,
  )!;
}

/**
 * The misplaced options inside one view's block.
 *
 * @param config - Configuration to inspect, raw or merged; only the block is read
 * @param block - Registry entry for the view
 * @returns One finding per ignored key, in the block's own order
 */
function misplacedInBlock(config: Record<string, unknown>, block: ViewBlock): MisplacedOption[] {
  const values = config[block.blockKey as string];
  if (!values || typeof values !== 'object' || Array.isArray(values)) return [];

  const ownKeys = new Set<string>([...block.overrideKeys, ...block.onlyKeys]);
  const from = block.blockKey as string;
  const findings: MisplacedOption[] = [];

  for (const key of Object.keys(values)) {
    if (ownKeys.has(key) || block.v8Keys?.includes(key)) continue;
    // Summary's, which v8's configuration names and `runtime.ts` hands on in List's block.
    if (block === VIEW_BLOCKS.list && (LIST_SUMMARY_KEYS as ReadonlyArray<string>).includes(key)) {
      continue;
    }
    // A view's own weather, unless the top-level block written before v6 decides every view's.
    if (key === 'weather' && !readsWeatherAsBefore(config as Pick<Types.Config, 'weather'>)) {
      continue;
    }

    // Ownership before the top level: a List-only option such as `compact_events_to_show` is a
    // top-level key too, but at the top level it still reaches List alone, so `list:` is where
    // it works rather than the whole card.
    const owners = blocksOwning(key);
    if (FETCH_TIME_KEYS.has(key)) {
      findings.push({ kind: 'fetch-time', key, from, to: [null] });
    } else if (owners.length > 0) {
      findings.push({ kind: 'wrong-view', key, from, to: owners });
    } else if (Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) {
      // Sent to the top level only where the view reads it there: `month.today_weekday_color`
      // moved up would still change nothing Month draws.
      const scope = Object.prototype.hasOwnProperty.call(VIEW_SCOPE, key)
        ? VIEW_SCOPE[key]
        : undefined;
      findings.push(
        scope && !scope.has(viewOfBlock(from))
          ? { kind: 'no-effect', key, from, to: [] }
          : { kind: 'card-wide', key, from, to: [null] },
      );
    } else if (calendarOnlyKeySet().has(key)) {
      findings.push({ kind: 'calendar', key, from, to: [] });
    } else {
      findings.push({ kind: 'unknown', key, from, to: [] });
    }
  }

  return findings;
}

/**
 * Every option written where the card ignores it.
 *
 * The one rule behind both the card's development warnings and the editor's notice, so the
 * two cannot disagree. Pass the configuration as the YAML holds it: top-level view-only keys
 * are found by own-property presence, which a merged configuration preserves only because
 * `DEFAULT_CONFIG` holds none of them.
 *
 * A top-level view-only key is reported once, with every block that owns it: the six column
 * keys are grid keys too, so `min_day_width` at the top level has two destinations.
 *
 * @param config - Configuration to inspect
 * @returns Top-level findings first, then each view block's, in registry order
 */
export function findMisplacedOptions(config: Readonly<Record<string, unknown>>): MisplacedOption[] {
  if (!config || typeof config !== 'object') return [];

  const findings: MisplacedOption[] = [];
  const reported = new Set<string>();

  for (const block of Object.values(VIEW_BLOCKS)) {
    for (const key of block.onlyKeys) {
      if (reported.has(key) || !Object.prototype.hasOwnProperty.call(config, key)) continue;
      reported.add(key);
      findings.push({ kind: 'view-only', key, from: null, to: blocksOwning(key) });
    }
  }

  // A calendar's option written for the whole card, such as `show_in_legend: false`, does nothing
  // there: no calendar reads the top level for it. It goes on the calendar it is for, so no Move.
  // Home Assistant's own card keys are the exception: its card wrapper reads `visibility` at the
  // top level whatever a calendar's `visibility` means under `entities:`.
  for (const key of Object.keys(config)) {
    if (calendarOnlyKeySet().has(key) && !HA_CARD_KEYS.has(key)) {
      findings.push({ kind: 'calendar', key, from: null, to: [] });
    }
  }

  for (const block of Object.values(VIEW_BLOCKS)) {
    findings.push(...misplacedInBlock(config as Record<string, unknown>, block));
  }

  return findings;
}

/**
 * Logs one misplaced option the way the card always has, in development builds.
 *
 * @param finding - The option and where it belongs
 * @param prefix - What its path starts with
 */
function warnAboutMisplacedOption(finding: MisplacedOption, prefix: string): void {
  const { key, from } = finding;
  const where = `${prefix}${from}.${key}`;

  switch (finding.kind) {
    case 'fetch-time':
      if (key === 'weather') {
        Logger.warn(
          `Ignoring "${where}": the top-level "weather:" names an entity, so it is the weather ` +
            `as written before v6 and decides every layout's. To set weather per layout, move ` +
            `its entity to "weather_entity" and its other options into each layout's "weather:".`,
        );
        return;
      }
      Logger.warn(
        `Ignoring "${where}": it determines which events are loaded from Home Assistant, ` +
          `so it cannot differ between views — switching views would have to refetch. ` +
          `Set "${key}" at the top level instead.`,
      );
      return;
    case 'card-wide':
      Logger.warn(
        `Ignoring "${where}": "${key}" is a valid top-level option but cannot be overridden ` +
          `per view. Set it at the top level instead.`,
      );
      return;
    case 'no-effect':
      Logger.warn(
        `Ignoring "${where}": it has no effect in ${viewOfBlock(from!)} view, ` +
          `here or at the top level.`,
      );
      return;
    case 'wrong-view':
      Logger.warn(
        `Ignoring "${where}": it belongs in ${finding.to.map((block) => `"${block}:"`).join(' or ')}, ` +
          `not in "${from}:".`,
      );
      return;
    case 'view-only':
      for (const block of finding.to) {
        Logger.warn(
          `Ignoring top-level "${prefix}${key}": it is a ${block}-view-only option and has no effect ` +
            `outside the "${block}:" block. Move it to "${block}: { ${key}: ... }".`,
        );
      }
      return;
    case 'calendar':
      Logger.warn(
        `Ignoring "${from === null ? prefix + key : where}": it is an option of one calendar. ` +
          `Set it on that calendar under "entities:".`,
      );
      return;
    case 'unknown':
      Logger.warn(`Ignoring "${where}": not a recognized option.`);
  }
}

//-----------------------------------------------------------------------------
// WIDTH FALLBACK
//-----------------------------------------------------------------------------

/** Horizontal padding the card reserves for itself in column view, in pixels. */
const COLUMN_CARD_PADDING_PX = 32;

/**
 * Inline padding on the grid's axis track, in pixels — start, then end.
 *
 * 🚨 These two are the *source* of `.grid-axis { padding-inline: … }`, which
 * interpolates them rather than restating them. {@link maxContentAxisPx} subtracts this
 * padding before scaling its reservation by `time_font_size` and adds it back after,
 * because padding is a fixed length that does not follow the font. A second copy of `4`
 * and `8` in the stylesheet is exactly how that subtraction would quietly stop matching
 * the width it is subtracted from — the reservation would keep scaling a padding the
 * card no longer draws, or stop scaling text the card does.
 */
export const GRID_AXIS_PADDING_START_PX = 4;
export const GRID_AXIS_PADDING_END_PX = 8;

/** The part of a painted axis track that is padding rather than text. */
const GRID_AXIS_PADDING_PX = GRID_AXIS_PADDING_START_PX + GRID_AXIS_PADDING_END_PX;

/**
 * Conservative pixel reservation for a content-sized grid axis labeled on the hour,
 * **at the shipped {@link GRID_AXIS_BASE_FONT_PX} label size**.
 *
 * The actual track is measured by CSS from the widest hour label. Width fitting runs
 * before that grid exists, so it cannot read the track. Forty-eight pixels covers the
 * shipped 12px labels in both 24-hour and 12-hour formats, including the axis's 12px
 * inline padding. An explicit pixel `axis_width` is accounted for exactly.
 *
 * It is a baseline rather than an absolute: `time_font_size` scales the labels, so
 * {@link maxContentAxisPx} scales this constant's text portion with it. Read the two
 * together — this number alone is only the answer at the default font.
 *
 * Measured on the deployed build (`?v=585`, 1920px viewport) at the shipped
 * `axis_label_minutes: 60`: the painted `.grid-axis` track is 46.77px in 12-hour format
 * (`12 PM`) and 25.48px in 24-hour format (`12`), so 48 covers the wider of the two. The
 * margin is only 1.23px, which is the shipped constant's own tightness and not something
 * this change moved — the coarser cadences draw a strict subset of the same labels and
 * cannot widen it.
 */
const GRID_MAX_CONTENT_AXIS_PX = 48;

/**
 * The same reservation for an axis labeled below the hour.
 *
 * 🚨 This second constant is the whole reason `axis_label_minutes` is more than a
 * formatting change. A cadence under an hour puts minutes on every label, so `12 AM`
 * becomes `12:30 PM` and the `max-content` gutter widens itself for free — while this
 * arithmetic, which decides how many day columns fit and whether the grid falls back to
 * another view at all, would carry on reserving the hour-label width. The card renders
 * plausibly and simply fits one column too many.
 *
 * Measured the same way, at `axis_label_minutes: 30`: 63.14px in 12-hour format
 * (`12:30 PM`) and 41.86px in 24-hour format (`12:30`). The reservation cannot read
 * `time_24h` — it runs before the view is resolved and `time_format: language` is not
 * decided until a `hass` is in hand — so it reserves the wider of the two. 72 rather
 * than 64 because over-reserving sheds a column marginally early and under-reserving
 * overflows the card, and only one of those is recoverable by widening the browser.
 *
 * Like its hourly counterpart this is the figure at the shipped
 * {@link GRID_AXIS_BASE_FONT_PX}; {@link maxContentAxisPx} scales its text portion.
 */
const GRID_MAX_CONTENT_AXIS_MINUTES_PX = 72;

/**
 * The widest the now pill is drawn, at the shipped {@link GRID_AXIS_BASE_FONT_PX}: `22:58` in bold
 * at the hour labels' size, with its padding. It reserves nothing, since a content-sized axis keeps
 * the hour labels' width and the pill reaches past it into the card's inline padding; it is only
 * the width a pixel `axis_width` must hold for the pill to be drawn there ({@link axisHoldsNowPill}).
 *
 * Measured at the shipped font, 38.8px in Home Assistant's Roboto in Chromium and WebKit alike,
 * and 43.8px in WebKit's system font, the widest seen. The whole pill is sized in its own em, so
 * this scales with `time_font_size` whole.
 */
const GRID_NOW_PILL_PX = 44;

/**
 * Width band, in pixels, by which the column-to-list threshold is lowered once
 * column view is already showing.
 *
 * A single threshold oscillates: switching to column view changes the card's height,
 * which in a masonry dashboard can change the available width, which can switch the
 * view straight back. Two thresholds make the switch a Schmitt trigger, so a card
 * sitting on the boundary settles instead of flapping.
 *
 * The band is centered on the computed threshold: half above to enter, half below to
 * leave. That keeps the calculated threshold as the midpoint while absorbing scrollbar
 * width and sub-pixel rounding.
 */
export const VIEW_SWITCH_HYSTERESIS_PX = 32;

/**
 * Replaces a negative gutter with the shipped default.
 *
 * `column-gap` is defined as `normal | <length-percentage [0,∞]>`, so a browser
 * discards a negative value outright and renders no gutter at all. Passing one
 * through would make the threshold arithmetic below *subtract* space that the
 * layout is in fact not saving, selecting more columns than can fit: at 280px with
 * three days, a 140px floor and a `-100px` gutter the threshold falls to 252px, so
 * columns render 83px wide against the 140px minimum the user asked for. Tracks are
 * `minmax(0, 1fr)`, so nothing downstream re-imposes that floor — the arithmetic is
 * the only thing holding it.
 *
 * Substituting the default rather than clamping to zero keeps the value that reaches
 * the renderer a valid length, so the separator offset — `calc(-0.5 * (gap + width))`,
 * which turns a negative gap into a *positive* margin and survives the browser's
 * validity check — stays centered in the gutter it is drawn in.
 *
 * This mirrors the `parsed > 0` guard {@link normalizeColumnValue} already applies to
 * `min_day_width`, the other operand of the same expression. Zero is legitimate here
 * and is kept, where a zero column width would not be.
 *
 * Only a leading minus is detected. A negative buried inside `calc()` is not, which is
 * the same bound the threshold arithmetic already accepts for non-pixel lengths.
 *
 * @param value - Configured gutter, as a CSS length
 * @returns The value, or the shipped default when it is negative
 */
export function sanitizeGutter(value: string): string {
  return value.trim().startsWith('-') ? DEFAULT_CONFIG.day_spacing : value;
}

/**
 * Reads a plain pixel length, or falls back.
 *
 * Shares {@link AXIS_WIDTH_PX} with `normalizeAxisWidth` for the reason that regex's own
 * docblock gives: a second copy is how two readers of the same CSS length start
 * disagreeing about what counts as one.
 */
function parsePixelLength(value: string, fallback: number): number {
  const match = AXIS_WIDTH_PX.exec(value.trim());
  return match ? Number.parseFloat(match[1]) : fallback;
}

// Threshold arithmetic can only use plain pixel lengths. Gutters additionally route
// through `sanitizeGutter`, so a negative one reserves the shipped default rather than
// subtracting width. Do not reuse this for lengths that are not gutters: substituting
// `day_spacing` for a negative font size would scale the axis by 10/12 and under-reserve.
function parsePx(value: string, fallback: number): number {
  return parsePixelLength(sanitizeGutter(value), fallback);
}

/**
 * How tall Grid draws an hour where nothing compresses it, for arithmetic that needs pixels: the
 * shipped height for one written in any other unit.
 *
 * @param config - Merged configuration
 * @returns The height in pixels
 */
export function hourHeightPx(config: Types.Config): number {
  return parsePixelLength(
    resolveTimeGridOption(config, 'hour_height'),
    parsePixelLength(TIME_GRID_DEFAULTS.hour_height, 48),
  );
}

// Derived so the threshold fallback matches the rendered default gutter.
const DEFAULT_DAY_GAP_PX = parsePx(DEFAULT_CONFIG.day_spacing, 10);

// Derived, for the same reason, so the font the axis constants were measured at is read
// from the shipped default rather than restated as a literal beside it.
const GRID_AXIS_BASE_FONT_PX = parsePixelLength(DEFAULT_CONFIG.time_font_size, 12);

/**
 * Computes the card width, in pixels, at or above which `days` columns can render.
 *
 * ```
 * column.min_day_width x days + card padding + (days - 1) x gutter
 * ```
 *
 * Grid view additionally reserves its time-axis track and one more gutter, because its
 * template has `axis + days` tracks rather than only day tracks.
 *
 * Column reduction needs a threshold per candidate column count, so the count is an
 * argument rather than read from `days_to_show`.
 *
 * @param config - Merged configuration, defaults already applied
 * @param days - Number of columns to size for
 * @returns Minimum card width in pixels for that many columns
 */
export function computeColumnThresholdPxFor(
  config: Types.Config,
  days: number,
  view: Types.EffectiveView = 'column',
): number {
  const count = Math.max(1, Math.floor(days));
  const gutter = dayColumnGutterPx(config, view);
  const minDayWidth = resolveMinDayWidth(config, view);
  const viewOverhead = dayColumnViewOverheadPx(config, view, gutter, count);

  return minDayWidth * count + COLUMN_CARD_PADDING_PX + (count - 1) * gutter + viewOverhead;
}

/**
 * Width occupied before the repeating day tracks begin.
 *
 * Column view has no leading track unless it draws lanes, which add the track naming each lane's
 * row (`UI.LANE_TRACK`) and a gap; one or two days do without it, the names standing over them
 * ({@link namesOverDays}). Grid view has a time axis followed by a gap, and omitting
 * either lets the fitted day tracks fall below `min_day_width`.
 *
 * The axis value arrives through {@link normalizeAxisWidth}, so it is either a pixel
 * length this reads exactly or `max-content`, and the two branches below are the whole
 * vocabulary rather than a match plus a catch-all. That is what stops a length the
 * browser honors and this cannot read — `3.5em`, `50%`, `calc(48px + 1em)` — from
 * painting its true width while being reserved at {@link GRID_MAX_CONTENT_AXIS_PX}.
 */
function dayColumnViewOverheadPx(
  config: Types.Config,
  view: Types.EffectiveView,
  gutter: number,
  days = NAMES_OVER_DAYS + 1,
): number {
  if (view === 'column') {
    // The track at the start of Columns' rows that names each lane, and the gutter after it.
    return days > NAMES_OVER_DAYS && laneFit(config, view) ? UI.LANE_TRACK + gutter : 0;
  }

  if (view !== 'grid') {
    return 0;
  }

  const axisWidth = String(resolveTimeGridOption(config, 'axis_width')).trim();
  const match = AXIS_WIDTH_PX.exec(axisWidth);
  const axis =
    match !== null
      ? Number.parseFloat(match[1])
      : axisWidth === 'max-content' && !resolveTimeGridOption(config, 'show_axis_labels')
        ? 0
        : maxContentAxisPx(config, view);

  return axis + gutter;
}

/**
 * Reservation for a `max-content` axis, chosen by what the labels say and how large
 * they are drawn.
 *
 * The cadence decides the format — below the hour every label carries minutes — so it
 * decides how many characters there are, and this is the only place the arithmetic can
 * learn that. The `show_axis_labels: false` branch above is deliberately tested first,
 * so switching the labels off still reserves nothing whatever the cadence says; the
 * cadence is moot then and must not cost anything.
 *
 * `time_font_size` decides how wide each of those characters is drawn. Both constants
 * were measured at the shipped {@link GRID_AXIS_BASE_FONT_PX}, so a larger font paints a
 * wider axis than they reserve, and `fitColumns` — believing it has room it does not
 * have — grants a day column that will not fit. Nothing is mis-painted: `max-content`
 * always sizes the track correctly. Only this estimate of it was wrong.
 *
 * Only the *text* scales. {@link GRID_AXIS_PADDING_PX} is a fixed length that does not
 * follow the font, so it is subtracted before scaling and added back after; scaling the
 * whole constant would over-reserve badly at large sizes. At the shipped font the factor
 * is exactly 1 and this returns each constant unchanged — an identity that falls out of
 * the arithmetic rather than a special case guarding it.
 *
 * A non-pixel `time_font_size` (`1.5em`, `larger`, `calc(…)`) cannot be resolved without
 * a layout context. Where Grid draws lanes, the card measures it (`_gridTimeFontPx`), since how
 * many stay whole decides the sidebar. Elsewhere it falls back to the base font and the factor is
 * 1 again: the unscaled constant, which is precisely what shipped before this scaled anything and so
 * is strictly no worse. Deliberately no warning — `time_font_size` is card-wide and
 * behaves correctly in list and column view, so warning from grid would fire on
 * configurations that are fine.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - Effective view, so a `time_grid:` block override is honored
 * @returns Pixels to reserve for the axis track
 */
function maxContentAxisPx(config: Types.Config, view: Types.EffectiveView): number {
  const cadence = Number(resolveTimeGridOption(config, 'axis_label_minutes'));
  const base = cadence % 60 === 0 ? GRID_MAX_CONTENT_AXIS_PX : GRID_MAX_CONTENT_AXIS_MINUTES_PX;
  const fontPx = axisFontPx(config, view);

  return (base - GRID_AXIS_PADDING_PX) * (fontPx / GRID_AXIS_BASE_FONT_PX) + GRID_AXIS_PADDING_PX;
}

/**
 * The hour labels' size in pixels: where only layout can resolve it, as the card measured it, or the
 * base size where it did not.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - Effective view, so a `time_grid:` block override is honored
 * @returns Pixels
 */
function axisFontPx(config: Types.Config, view: Types.EffectiveView): number {
  return parsePixelLength(
    String(resolveViewOption(config, 'time_font_size', view)),
    config._gridTimeFontPx ?? GRID_AXIS_BASE_FONT_PX,
  );
}

/** A font size the reservation reads exactly: a pixel length. */
const PIXEL_FONT = /^\d+(?:\.\d+)?px$/i;

/**
 * The font sizes Grid is laid out by that only the page can resolve, such as `1.5rem` or a variable.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns Each as written: the hours' and counts', and the events' titles'
 */
export function relativeGridFonts(config: Types.Config): { time?: string; title?: string } {
  const read = (option: 'time_font_size' | 'event_font_size') => {
    const size = String(resolveViewOption(config, option, 'grid')).trim();
    return PIXEL_FONT.test(size) ? undefined : size;
  };
  return { time: read('time_font_size'), title: read('event_font_size') };
}

/**
 * Whether Grid's axis has room for the now pill. A content-sized axis always does: the pill reaches
 * past it into the card's inline padding, and where that padding is too narrow, the pill widens
 * the axis just enough (`.grid-now-pill-sample`). A pixel `axis_width` does when the whole pill fits
 * inside it, at a pixel `time_font_size`, since a fixed track cannot widen and the padding beside it
 * is a theme's to remove. A narrower axis, or a font size only layout can resolve, would risk a
 * clipped time, so it draws no pill and keeps its hour labels, and the faint line and today's line
 * still mark the time.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns True when the pill is drawn
 */
export function axisHoldsNowPill(config: Types.Config): boolean {
  const match = AXIS_WIDTH_PX.exec(String(resolveTimeGridOption(config, 'axis_width')).trim());
  if (match === null) return true;
  // A size only layout can resolve, such as `1.5rem`, cannot be measured against a pixel axis
  // here, so the pill is left out rather than drawn clipped.
  const font = String(resolveViewOption(config, 'time_font_size', 'grid'));
  if (!PIXEL_FONT.test(font.trim())) return false;

  return (
    Number.parseFloat(match[1]) >=
    (GRID_NOW_PILL_PX * axisFontPx(config, 'grid')) / GRID_AXIS_BASE_FONT_PX
  );
}

// Resolved through `resolveViewOption` rather than by hand, so this cannot disagree with
// the gutter the renderer draws. It read the block override and then fell straight back to
// the top-level value, skipping the view's divergent default — correct only while no view
// had one for `day_spacing`. Grid now does, and a hand-rolled copy of two thirds of the
// resolver would have had the threshold reserving 10px per gap for a layout drawing 2px:
// every arithmetic-driven decision (how many columns fit, and whether the grid falls back
// to a list at all) would have been made against a card that is not the one on screen.
function dayColumnGutterPx(config: Types.Config, view: Types.EffectiveView): number {
  return parsePx(String(resolveViewOption(config, 'day_spacing', view)), DEFAULT_DAY_GAP_PX);
}

// Normalizes a view's `days_to_show` to a usable column count.
export function configuredDays(config: Types.Config, view: Types.EffectiveView): number {
  return Math.max(1, Math.floor(resolveViewOption(config, 'days_to_show', view)));
}

function widthFallbackDefaults(view: Types.EffectiveView): Readonly<Record<string, unknown>> {
  return VIEW_BLOCKS[view]?.onlyDefaults ?? COLUMN_DEFAULTS;
}

/**
 * The narrowest a day may be in Columns or Grid, in pixels: its `min_day_width`, with what lanes
 * add (a grid day's slices, a column day's start room). Every fit reads it, and so does a crammed
 * layout's day track, which holds it and scrolls sideways (backlog item 663).
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - Columns or Grid
 * @returns The width in pixels
 */
export function resolveMinDayWidth(config: Types.Config, view: Types.EffectiveView): number {
  const dayWidth = ownDayWidth(config, view);

  // A grid day drawing lanes needs room for each of its slices, so the card sheds a day before a
  // lane falls below its width. Every fit below reads the day's width through here, the
  // hysteresis band and the editor's width table included, so they all count the lanes alike.
  // Columns' lanes are rows, which take none of a day's width (`dayColumnViewOverheadPx`).
  const lanes = view === 'grid' ? laneFit(config, view) : null;
  if (lanes) return Math.max(dayWidth, lanes.count * lanes.width);
  // The gutter and any extra room for a to-do's ring do not spend `min_day_width`.
  return view === 'column' && laneFit(config, view)
    ? dayWidth + laneStartRoomPx(resolveEffectiveConfig(config, view), view)
    : dayWidth;
}

/** `min_day_width` as it is read, whatever lanes the day is divided among. */
function ownDayWidth(config: Types.Config, view: Types.EffectiveView): number {
  const overrides = blockValues(config, view) as Record<string, unknown> | undefined;
  const fallback = widthFallbackDefaults(view).min_day_width;
  const defaultValue = typeof fallback === 'number' ? fallback : COLUMN_DEFAULTS.min_day_width;
  const raw =
    overrides && Object.prototype.hasOwnProperty.call(overrides, 'min_day_width')
      ? overrides.min_day_width
      : defaultValue;
  const parsed = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

/**
 * Whether the configuration turns lanes on anywhere a layout could draw them: at the top level,
 * or in the block of a layout that can (`Lanes.LANE_VIEWS`). Read from the configuration as
 * written, before any layout's options are resolved, so a card that never asks pays nothing.
 *
 * @param config - Merged configuration
 * @param view - One layout to ask about, or every layout that can draw lanes
 * @returns True where some layout may draw lanes
 */
export function asksForLanes(config: Types.Config, view?: Types.EffectiveView): boolean {
  if (config.lanes === true) return true;
  const views = view ? [view] : [...Lanes.LANE_VIEWS];
  return views.some(
    (candidate) =>
      (blockValues(config, candidate) as Record<string, unknown> | undefined)?.lanes === true,
  );
}

/**
 * The lanes a layout lays its days out in, and the narrowest each may be: none where it draws
 * none.
 *
 * Counted from the configuration's own `entities`. The card hands its fits a configuration whose
 * `entities` are only those its visibility conditions show this viewer, so a lane hidden from
 * someone takes no room on their card, and which says how many of Grid's the calendar filter leaves
 * (`_gridLanes`), so hiding someone there brings days back. List and Columns, whose days take no
 * less room without a lane, count every one, and a press on a chip never refits them.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The layout fitted
 * @returns The number of lanes and the narrowest one, in pixels, or `null` for none
 */
export function laneFit(
  config: Types.Config,
  view: Types.EffectiveView,
): { count: number; width: number } | null {
  if (!Lanes.LANE_VIEWS.has(view)) return null;
  // Off unless the top level or the layout's own block turns it on: the fit of every card that
  // never does stays the arithmetic it always was, without resolving the layout's options.
  if (!asksForLanes(config, view)) return null;

  const effective = resolveEffectiveConfig(config, view);
  const every = Lanes.laneUniverse(effective, view).length;
  if (every === 0) return null;
  const count = view === 'grid' ? Math.min(every, config._gridLanes ?? every) : every;
  // List leaves the gutter and any extra room for a to-do's ring outside `min_lane_width`.
  const room = view === 'list' ? laneStartRoomPx(effective, view) : 0;
  return { count, width: effective.min_lane_width + room };
}

/** The narrowest lane of one day alone, in pixels (`dayLanePx`). */
export const DAY_LANE_PX = 64;

/** How much of the first lane out of view shows, as a share of one, so that it reads as more. */
const LANE_PEEK = 0.4;

/** The width one day has in Grid, beside the hour axis. */
function gridDayRoomPx(config: Types.Config, widthPx: number): number {
  const gutter = dayColumnGutterPx(config, 'grid');
  return widthPx - COLUMN_CARD_PADDING_PX - dayColumnViewOverheadPx(config, 'grid', gutter);
}

/**
 * The narrowest lanes of one day alone. They fit side by side at an author's `min_lane_width`, else
 * at {@link DAY_LANE_PX}; once they scroll, or in a day opened in place, none is narrower than that.
 * A card from before v8 has v7's 40px written for it as it is read (`v8/migrate.ts`).
 *
 * @param config - Merged configuration
 * @param opened - Whether the day was opened in place
 * @returns The width they fit at, and the least they are drawn at where they scroll
 */
function dayLanePx(config: Types.Config, opened: boolean): { fits: number; scrolls: number } {
  const own = blockValues(config, 'grid');
  const fits =
    own && Helpers.hasOwn(own, 'min_lane_width')
      ? resolveEffectiveConfig(config, 'grid').min_lane_width
      : DAY_LANE_PX;
  const scrolls = Math.max(DAY_LANE_PX, fits);
  return { fits: opened ? scrolls : fits, scrolls };
}

/**
 * Whether a day opened in place has room for lanes at all: two of them side by side. Any more
 * scroll into view.
 *
 * @param config - Merged configuration
 * @param widthPx - The width the day is drawn in, `null` before the first measurement
 * @returns True where it has, and until the width is known
 */
export function dayHoldsLanes(config: Types.Config, widthPx: number | null): boolean {
  return (
    widthPx === null ||
    widthPx <= 0 ||
    gridDayRoomPx(config, widthPx) >= 2 * dayLanePx(config, true).fits
  );
}

/**
 * How wide one day of Grid is drawn where its lanes need more room than the card has: every lane
 * at its narrowest or a little wider, so that the last one in view is cut, and the events area
 * scrolls them sideways (backlog item 773). `0` where they all fit.
 *
 * Read from the card's width and the configuration alone, so what is drawn never decides it.
 *
 * @param config - Merged configuration
 * @param widthPx - The width the day is drawn in, `null` before the first measurement
 * @param lanes - How many lanes it draws
 * @param opened - Whether the day was opened in place
 * @returns The day's width in pixels, or `0`
 */
export function dayLanesScrollPx(
  config: Types.Config,
  widthPx: number | null,
  lanes: number,
  opened = false,
): number {
  if (lanes < 2 || widthPx === null || widthPx <= 0) return 0;
  const room = gridDayRoomPx(config, widthPx);
  const { fits, scrolls } = dayLanePx(config, opened);
  if (lanes * fits <= room) return 0;
  // Two whole ones wherever there is room for them, whatever is left of the next.
  const whole = Math.max(room >= 2 * scrolls ? 2 : 1, Math.floor(room / scrolls - LANE_PEEK));
  return Math.round(lanes * Math.max(scrolls, room / (whole + LANE_PEEK)));
}

/**
 * How many lanes of one day are whole in view as it is drawn at a width: all of them where they fit,
 * else those `dayLanesScrollPx` leaves.
 *
 * @param config - Merged configuration
 * @param widthPx - The width the day is drawn in
 * @param lanes - How many lanes it has
 * @returns Their number
 */
function dayLanesWhole(config: Types.Config, widthPx: number, lanes: number): number {
  const across = dayLanesScrollPx(config, widthPx, lanes);
  // A width is rounded as it is written.
  return across === 0 ? lanes : Math.floor((gridDayRoomPx(config, widthPx) * lanes + 1) / across);
}

/**
 * Whether one day fits as Grid would draw it without lanes, which scroll where they need more.
 *
 * @param config - Merged configuration
 * @param widthPx - Card width, measured
 * @param drawn - Whether Grid is on screen, which keeps it a little narrower
 * @returns True where it fits
 */
function plainGridDayFits(config: Types.Config, widthPx: number, drawn: boolean): boolean {
  const halfBand = VIEW_SWITCH_HYSTERESIS_PX / 2;
  return (
    gridDayRoomPx(config, widthPx) >= ownDayWidth(config, 'grid') + (drawn ? -halfBand : halfBand)
  );
}

/**
 * Whether Grid's lanes scroll sideways where one day has no room for them, rather than sending the
 * card to the list: with a floor of one day, which an author's `min_days_to_show` raises, and
 * without `min_days_fallback: cramp`, which holds that many days and scrolls them. A viewer's Day
 * is a floor of one whatever the author's.
 *
 * @param config - Merged configuration
 * @param view - The layout
 * @returns True where they do
 */
function lanesMayScroll(config: Types.Config, view: Types.EffectiveView): boolean {
  return (
    view === 'grid' &&
    resolveMinDaysFallback(config, view) !== 'cramp' &&
    laneFit(config, view) !== null &&
    Math.min(resolveMinDaysToShow(config, view), layoutDays(config, view)) === 1
  );
}

/**
 * Whether Grid is asked for several days and has room for one of them: what its lanes come to on a
 * narrow card. Not where the author holds two days or more, which then scroll or make a list.
 *
 * @param config - Merged configuration, with Grid's lanes as they are asked about
 * @param widthPx - Card width, measured
 * @param drawn - Grid as it is on screen, where it is drawn so now, which keeps its days a little
 *   narrower; else null
 * @returns True where one day alone fits
 */
export function leavesOneDay(
  config: Types.Config,
  widthPx: number,
  drawn: ColumnFit | null,
): boolean {
  return (
    layoutDays(config, 'grid') > 1 &&
    resolveMinDaysToShow(config, 'grid') === 1 &&
    fittedColumns('grid', config, widthPx, drawn) < 2
  );
}

/**
 * The widths of the lines a Columns lane's start can stand beside, as CSS lengths: the lane rail,
 * and each rule between two days, weeks or months the card draws. A lane's room (`laneStartRoomPx`)
 * is reserved for the widest, at every day alike.
 *
 * @param config - Configuration resolved for Columns
 * @returns The widths, the rail's first
 */
export function columnRuleWidths(config: Types.Config): string[] {
  const widths = ['1px'];
  const day = daySeparatorRule(config, true);
  if (day && day.width.trim() !== '') widths.push(day.width);
  for (const width of [config.week_separator_width, config.month_separator_width]) {
    if (width.trim() !== '' && !isZeroLength(width)) widths.push(width);
  }
  return widths;
}

/**
 * How much later a lane starts on a card whose lists put to-dos on its days (backlog items 619
 * and 699), in List and Columns. A to-do's ring stands on the axis its row shares with an event's
 * accent bar, and reaches past the bar by half a ring, 0.575 of the event font at the largest scale
 * a linked calendar draws its to-dos at, less the bar's own half and its inset in a tinted event,
 * or without the day line less the 5px its check cell's middle stands past the bar.
 *
 * Events keep `max((gap - rule) / 2, 8 - (rule - 1) / 2)` from the line before a lane, as they keep
 * it from the line after, the line standing in the middle of the gap. A lane holding to-dos adds
 * 4px for their wash and whatever the ring needs beyond that base event gap to keep
 * `LANE_RING_CLEARANCE_PX` from the line: nothing at the default ring size in a tinted event or
 * without the day line, and 0.55px in an untinted one. Wider rules and larger rings can need more.
 * In an untinted List it is never less than the wash needs to keep those 4px from the line, the
 * wash starting `LANE_TODO_WASH_REACH_PX` before an event's edge, or a larger ring's reach and 1px
 * (backlog item 864), which only a wide line or a narrow gap calls on. Columns' fit, and a tinted
 * List's, are not touched by it.
 *
 * The to-do stylesheet sets the room itself, from the same sizes as lengths
 * (`--calendar-card-lane-start-room`), and a scrolling List's tracks take that value directly. This
 * is the same room in pixels for the fits, which read a size given in anything but pixels (or
 * `calc()` of one) at the shipped one, as every fit here does.
 *
 * @param config - Configuration resolved for the layout
 * @param view - The layout
 * @returns The room, in CSS pixels; 0 where no to-do stands in a lane
 */
export function laneStartRoomPx(config: Types.Config, view: Types.EffectiveView): number {
  const days = config._todoDays;
  if (!days || (view !== 'list' && view !== 'column')) return 0;
  const ring =
    0.575 * parsePixelLength(String(config.event_font_size), LANE_EVENT_FONT_PX) * days.scale;
  // How far the ring's center stands past the event's edge, less: 5px for its check cell's middle
  // without the day line, its axis's own offset with it.
  let center = 5;
  if (days.dayLine[view]) {
    const inset = config.event_background_opacity > 0 ? 4 : 0;
    const bar = parsePixelLength(String(config.vertical_line_width), LANE_BAR_WIDTH_PX);
    center = inset + bar / 2;
  }
  const reach = ring - center;
  // The wash starts before the edge by 8px, or by the ring's reach and 1px where a ring is larger;
  // a ring never starts before its row, 13px before its center (backlog item 864).
  const wash = Math.max(LANE_TODO_WASH_REACH_PX, Math.min(ring, 13) - center + 1);
  // The rail before the first lane stays 1px wide where the rule between lanes is none.
  const rule =
    view === 'list'
      ? Math.max(1, parseRulePx(config.lane_separator_width, LANE_RULE_WIDTH_PX))
      : Math.max(
          ...columnRuleWidths(config).map((width) => parseRulePx(width, LANE_RULE_WIDTH_PX)),
        );
  const gap = view === 'list' ? UI.LANE_GAP : parsePx(config.day_spacing, DEFAULT_DAY_GAP_PX);
  const away = Math.max((gap - rule) / 2, LANE_EVENT_GAP_PX - (rule - 1) / 2);
  const ringRoom = LANE_TODO_WASH_INSET_PX + Math.max(0, reach + LANE_RING_CLEARANCE_PX - away);
  // An untinted List's wash reaches as far as its rings need, and keeps 4px from the line before a
  // lane; Columns' fit, and a tinted List's, stay as they were.
  return view === 'list' && config.event_background_opacity <= 0
    ? Math.max(ringRoom, wash + LANE_TODO_WASH_INSET_PX - away)
    : ringRoom;
}

/**
 * How a list drawing lanes lays them out at a width:
 *
 * - `matrix`: a column per lane beside the dates, the lanes sharing the card's width;
 * - `scroll`: the same, each lane at least `min_lane_width` wide, scrolling sideways under the
 *   dates, which stay where they are;
 * - `list`: the plain list without lanes, under `lanes_fallback: list`.
 */
export type ListLaneMode = 'matrix' | 'scroll' | 'list';

/** Horizontal padding a list card reserves for itself: 8px at its start and 16px at its end. */
const LIST_CARD_PADDING_PX = 24;

/**
 * The room a list drawing lanes keeps beside its dates (`.lane-matrix > .lane-day > .date-column`):
 * 16px at the start, 8px to the band's edge and 8px inside it, at the end what keeps a date 8px
 * from the line beside it, which stands in the middle of the gap, and that gap.
 */
const LANE_DATE_COLUMN_ROOM_PX = 16 + Math.max(0, 8 - (UI.LANE_GAP - 1) / 2) + UI.LANE_GAP;

/** The day number a list's date column is sized from, when it is not given in pixels. */
const LIST_DAY_FONT_PX = parsePixelLength(DEFAULT_CONFIG.day_font_size, 26);

/** What an event keeps from the line on either side of its lane. */
const LANE_EVENT_GAP_PX = 8;

/** Additional room for the to-do wash in a List or Columns lane, and what it keeps from a line. */
const LANE_TODO_WASH_INSET_PX = 4;

/** How far a day's washes start before its events' edge, where a ring needs no more. */
const LANE_TODO_WASH_REACH_PX = 8;

/** What a to-do's ring keeps from the line before its lane at the least. */
const LANE_RING_CLEARANCE_PX = 1.5;

/** The event font a to-do's ring is sized from, when it is not given in pixels. */
const LANE_EVENT_FONT_PX = parsePixelLength(DEFAULT_CONFIG.event_font_size, 14);

/** The line between two lanes' width, when it is not given in pixels. */
const LANE_RULE_WIDTH_PX = parsePixelLength(DEFAULT_CONFIG.lane_separator_width, 1);

/** A line's width in pixels, `calc()` of a pixel length read as that length. */
function parseRulePx(value: string, fallback: number): number {
  let text = value.trim();
  for (let match = /^calc\((.*)\)$/i.exec(text); match; match = /^calc\((.*)\)$/i.exec(text)) {
    text = match[1].trim();
  }
  return parsePixelLength(text, fallback);
}

/** An accent bar's width, when it is not given in pixels. */
const LANE_BAR_WIDTH_PX = parsePixelLength(DEFAULT_CONFIG.vertical_line_width, 2);

/**
 * The narrowest card a list's lanes fit side by side in, each at `min_lane_width`: the card's
 * padding, the date column as the stylesheet sizes it, from the day number at the largest scale a
 * date is drawn at, and each lane with the gap between two.
 *
 * The card passes the date column's width it measured, which holds for any size. Without one, as
 * in the editor's width table, a day number given in anything but pixels is read at the shipped
 * size, as the grid's axis reads a time size it cannot resolve. Beside it, the room the date
 * column keeps from the first lane ({@link LANE_DATE_COLUMN_ROOM_PX}).
 *
 * @param config - Merged configuration, defaults already applied
 * @param lanes - The list's lanes ({@link laneFit})
 * @param dateWidthPx - The date column's width as drawn, padding aside, in CSS pixels, where the
 *   card has measured it
 * @returns The width, in CSS pixels
 */
export function listLaneThresholdPx(
  config: Types.Config,
  lanes: { count: number; width: number },
  dateWidthPx?: number | null,
): number {
  const list = resolveEffectiveConfig(config, 'list');
  const scale = (value: unknown) => (typeof value === 'number' && value > 0 ? value : 1);
  const dateScale = Math.max(1, scale(list.today_date_scale), scale(list.past_date_scale));
  const dayFontPx = parsePixelLength(String(list.day_font_size), LIST_DAY_FONT_PX);
  const dateWidth = dateWidthPx && dateWidthPx > 0 ? dateWidthPx : dayFontPx * 1.75 * dateScale;
  const dateColumn = dateWidth + LANE_DATE_COLUMN_ROOM_PX;

  return (
    LIST_CARD_PADDING_PX + dateColumn + lanes.count * lanes.width + (lanes.count - 1) * UI.LANE_GAP
  );
}

/**
 * How a list draws its lanes at a measured width, or `null` where it draws none.
 *
 * Hysteresis as every fit has it: a list drawing its lanes side by side keeps them down to half
 * the band below the width they need, and one that does not gains them only at half the band
 * above, so a card resting at the threshold settles. Before the first measurement the lanes are
 * drawn side by side, as a day-column view draws every day.
 *
 * @param config - Merged configuration, defaults already applied, its `entities` those shown to
 *   the viewer
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param previous - How the list's lanes are drawn now, `null` where they are not
 * @param dateWidthPx - The date column's width as drawn, where the card has measured it
 *   ({@link listLaneThresholdPx})
 * @returns The mode, or `null` where the list draws no lanes
 */
export function resolveListLaneMode(
  config: Types.Config,
  measuredWidthPx: number | null,
  previous: ListLaneMode | null,
  dateWidthPx?: number | null,
): ListLaneMode | null {
  const lanes = laneFit(config, 'list');
  if (!lanes) return null;
  if (measuredWidthPx === null || measuredWidthPx <= 0) return 'matrix';

  const threshold = listLaneThresholdPx(config, lanes, dateWidthPx);
  const halfBand = VIEW_SWITCH_HYSTERESIS_PX / 2;
  const fits =
    previous === 'matrix'
      ? measuredWidthPx >= threshold - halfBand
      : measuredWidthPx >= threshold + halfBand;
  if (fits) return 'matrix';
  return resolveEffectiveConfig(config, 'list').lanes_fallback === 'list' ? 'list' : 'scroll';
}

/**
 * Whether the card can page to days a side-by-side layout sheds: the toolbar's date navigation,
 * which a swipe comes with. Read from the configuration, so a card being edited, whose arrows do
 * nothing for now, draws as it will once it is not.
 *
 * @param config - Merged configuration
 * @returns True where the toolbar is shown with its date navigation
 */
function pagesToShedDays(config: Types.Config): boolean {
  const toolbar = resolveToolbar(config);
  return toolbar.show && toolbar.navigation;
}

/**
 * Resolves the fewest columns the card may reduce to.
 *
 * Unset, Grid's is its `TIME_GRID_DEFAULTS` entry, and Columns' is
 * {@link COLUMN_MIN_DAYS_DEFAULT} on a card whose toolbar pages, where the arrows and a swipe
 * reach the days it sheds. Elsewhere it is its own `days_to_show`, so a card with no way to reach
 * a shed day keeps every day or falls back to the list, as Columns always did before it shed;
 * and so it is under `min_days_fallback: cramp`, which keeps every day. That makes Columns'
 * default dynamic, so it cannot live in `COLUMN_DEFAULTS`. The result is clamped into
 * `[1, days_to_show]`.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns Column floor, within `[1, days_to_show]`
 */
export function resolveMinDaysToShow(
  config: Types.Config,
  view: Types.EffectiveView = 'column',
): number {
  const days = configuredDays(config, view);
  const overrides = blockValues(config, view) as Record<string, unknown> | undefined;
  const fallback = widthFallbackDefaults(view).min_days_to_show;
  const defaultValue =
    typeof fallback === 'number' && Number.isFinite(fallback)
      ? Math.floor(fallback)
      : view === 'column' &&
          resolveMinDaysFallback(config, view) !== 'cramp' &&
          pagesToShedDays(config)
        ? COLUMN_MIN_DAYS_DEFAULT
        : days;

  if (!overrides || !Object.prototype.hasOwnProperty.call(overrides, 'min_days_to_show')) {
    return Math.min(days, Math.max(1, defaultValue));
  }

  const raw = overrides.min_days_to_show;
  const parsed = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));

  if (!Number.isFinite(parsed)) {
    return Math.min(days, Math.max(1, defaultValue));
  }

  return Math.min(days, Math.max(1, Math.floor(parsed)));
}

/**
 * Resolves what the card does below its narrowest permitted column layout.
 *
 * Validates against the two legal values so typos fall back to `'list'`.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns `'list'` or `'cramp'`
 */
export function resolveMinDaysFallback(
  config: Types.Config,
  view: Types.EffectiveView = 'column',
): Types.ColumnMinDaysFallback {
  const overrides = blockValues(config, view) as Record<string, unknown> | undefined;
  const fallback = widthFallbackDefaults(view).min_days_fallback;
  const value =
    overrides && Object.prototype.hasOwnProperty.call(overrides, 'min_days_fallback')
      ? overrides.min_days_fallback
      : fallback;

  return value === 'cramp' ? 'cramp' : 'list';
}

/**
 * Whether a side-by-side layout keeps its fewest days at a width that has no room for them, scrolled
 * sideways, rather than fall back to the list: where its author says so, and beside an open to-do
 * sidebar on a card with room for the layout, which the lists never turn into another one.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The layout
 * @returns True where it holds them
 */
export function holdsDays(config: Types.Config, view: Types.EffectiveView): boolean {
  return (
    resolveMinDaysFallback(config, view) === 'cramp' ||
    // One day in lanes scrolls through those instead.
    (config._shown?.besideLists === true && !lanesMayScroll(config, view))
  );
}

/**
 * What a side-by-side layout does when the card is too narrow for every day, as one choice: the
 * editor's When Too Narrow.
 *
 * - `fewer`: sheds days down to its floor, then falls back to List. The default, and what an unset
 *   `min_days_to_show` reads as whatever it resolves to.
 * - `list`: falls back to List at once, keeping every day or none: a floor written at the layout's
 *   day count or above it.
 * - `cramp`: `min_days_fallback: cramp`, which sheds days down to its floor, every day where it is
 *   unset, then keeps that many at `min_day_width` and scrolls them sideways (backlog item 663).
 *
 * Read from what is written as well as what it resolves to, so no combination reads as a choice
 * that would write it otherwise. Pure.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - Columns or Grid
 * @returns The choice the configuration amounts to
 */
export function narrowFit(
  config: Types.Config,
  view: Types.EffectiveView,
): 'fewer' | 'list' | 'cramp' {
  if (resolveMinDaysFallback(config, view) === 'cramp') return 'cramp';
  const overrides = blockValues(config, view) as Record<string, unknown> | undefined;
  const floorWritten = !!overrides && Helpers.hasOwn(overrides, 'min_days_to_show');
  const everyDay = resolveMinDaysToShow(config, view) >= configuredDays(config, view);
  return floorWritten && everyDay ? 'list' : 'fewer';
}

/**
 * The day count a side-by-side layout draws at most: its `days_to_show`, as a whole number of at
 * least one, or fewer where a viewer asked for fewer (`config/v8/shown.ts`). What When Too Narrow's
 * "Show a list" writes as the floor.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The layout
 * @returns Its day count
 */
export function layoutDays(config: Types.Config, view: Types.EffectiveView): number {
  return Math.min(configuredDays(config, view), config._shown?.atMost?.[view] ?? Infinity);
}

//-----------------------------------------------------------------------------
// LOADED RANGE
//-----------------------------------------------------------------------------

/**
 * The views this configuration can put on screen, whatever the width or the device.
 *
 * While the toolbar's view switcher is drawn, the layouts it offers (`switcherOffers`): `view`
 * and those `view_switcher_layouts` names, in `VIEWS` order. Otherwise `view`. Either way, plus
 * list when one of them falls back to it for lack of room — that fallback draws list's own
 * options, `days_to_show` included, so list's count has to be loaded too. And the views the mode
 * menu reaches beyond those (`config/v8/shown.ts`).
 *
 * 🚨 The switcher counts only when the toolbar is shown, which `switcherOffers` sees to. The
 * shipped toolbar has `view_switcher: true` and `show: false`, so reading the switcher flag alone
 * would load every view's range for nearly every card. Mirrors the card's `_wantsViewSwitcher`.
 *
 * Decided by configuration alone, never by width: a load that followed the width would
 * refetch whenever a tablet turned.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The reachable views, the configured `view` first when the switcher is not drawn
 */
export function reachableViews(config: Types.Config): ReadonlyArray<Types.EffectiveView> {
  const offered = switcherOffers(config);
  const beside = config._shown?.reach ?? [];
  const switched = offered.length > 0 ? offered : [config.view];
  const shown = [...switched, ...beside.filter((view) => !switched.includes(view))];
  const fallsBack = shown.some(
    (candidate) =>
      VIEWS_WITH_WIDTH_FALLBACK.has(candidate) &&
      resolveMinDaysFallback(config, candidate) === 'list',
  );

  return fallsBack && !shown.includes('list') ? [...shown, 'list'] : shown;
}

/**
 * The longest `days_to_show` among the views the card can show that draw a count of days:
 * every view but month, which draws its weeks whatever the count says, and Year, which loads its
 * own events. A card that can show
 * month alone draws no count, and this is its top-level `days_to_show`.
 *
 * Each of those views then draws a prefix of one load, which is why switching views never
 * refetches. Resolved through {@link resolveViewOption}, so an invalid block value counts
 * exactly as the view will draw it, and a card that sets no per-view count loads its
 * top-level value unchanged. Month's weeks join the load in {@link loadConfig}.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns Days to load from the start date
 */
export function loadedDaysToShow(config: Types.Config): number {
  const counted = reachableViews(config).filter((view) => view !== 'month' && view !== 'year');
  if (counted.length === 0) return config.days_to_show;
  return Math.max(
    ...counted.map((view) => resolveViewOption(config, 'days_to_show', view)),
    config._shown?.days ?? 0,
  );
}

/**
 * The first day of the week row holding a day: that day, or the last first weekday before it.
 *
 * From local calendar fields, so the answer is a date whatever daylight-saving change lies
 * between them. On a day with no midnight, where the clocks spring forward at 00:00, it is that
 * day's first moment.
 *
 * @param day - Any moment on the day
 * @param firstDayOfWeek - First day of the week, 0 for Sunday
 * @returns The row's first day, at local midnight
 */
export function monthRowsStart(day: Date, firstDayOfWeek: number): Date {
  const first = ((Math.trunc(firstDayOfWeek) % 7) + 7) % 7;
  return addDays(day, -((Zone.day(day) - first + 7) % 7));
}

/**
 * The first day of a month's grid: the week row holding the 1st of the month a day falls in.
 *
 * @param day - Any day of the month, such as Month's home day ({@link monthHomeDay})
 * @param firstDayOfWeek - First day of the week, 0 for Sunday
 * @returns The grid's first day, at local midnight
 */
export function monthHomeRowsStart(day: Date, firstDayOfWeek: number): Date {
  return monthRowsStart(Zone.at(Zone.year(day), Zone.month(day), 1), firstDayOfWeek);
}

/**
 * Whether a month's first row is the week holding its start date (`month → start: week`), so it
 * shows the coming weeks and pages by them, rather than the week of the 1st of a calendar month.
 *
 * @param config - Configuration holding the `month:` block, merged or resolved for month
 * @returns True under `start: week`
 */
export function monthStartsAtWeek(config: Types.Config): boolean {
  return resolveMonthOption(config, 'start') === 'week';
}

/** The modes of Month (`month.mode`). */
export type MonthMode = 'full_month' | 'weeks' | 'day_list';

/**
 * The mode a month was asked for. The width and the height can leave it another to draw
 * (`MonthController.drawnMode`).
 *
 * @param config - Configuration holding the `month:` block, merged or resolved for month
 * @returns The mode
 */
export function monthMode(config: Types.Config): MonthMode {
  const start = resolveMonthOption(config, 'start');
  if (start === 'week') return 'weeks';
  return start === 'day_list' ? start : 'full_month';
}

/** Each configuration's small month, so a render finds the same object. */
const smallMonths = new WeakMap<Types.Config, Types.Config>();

/**
 * A card's configuration for the small month, drawn in place of a mode that did not fit: the Day
 * List's lines rather than the mode's, on the weeks the mode shows.
 *
 * @param config - Merged configuration
 * @returns The configuration, the same object where the two say the same
 */
export function smallMonthConfig(config: Types.Config): Types.Config {
  const block = blockValues(config, 'month') as { small?: Record<string, unknown> } | undefined;
  if (!block?.small) return config;
  let small = smallMonths.get(config);
  if (!small) {
    small = { ...config, month: block.small } as Types.Config;
    smallMonths.set(config, small);
  }
  return small;
}

/**
 * The week rows a month page draws: six for a calendar month, enough for any month, or
 * `month → weeks` from the week holding the start date.
 *
 * @param config - Configuration holding the `month:` block, merged or resolved for month
 * @returns The rows, 1 to 6
 */
export function monthWeekRows(config: Types.Config): number {
  return monthStartsAtWeek(config) ? resolveMonthOption(config, 'weeks') : MONTH_ROWS;
}

/**
 * The days a month page draws: its rows' (`monthWeekRows`).
 *
 * @param config - Configuration holding the `month:` block, merged or resolved for month
 * @returns The days, a multiple of seven
 */
export function monthPageDays(config: Types.Config): number {
  return monthWeekRows(config) * 7;
}

/**
 * The first day of the month page a day opens: the week holding the 1st of its month
 * ({@link monthHomeRowsStart}), or under `start: week` the week holding the day itself.
 *
 * @param day - The day, such as Month's home day ({@link monthHomeDay}) or a page's key
 * @param config - Configuration holding the `month:` block
 * @param firstDayOfWeek - First day of the week, 0 for Sunday
 * @returns The page's first day, at local midnight
 */
export function monthPageRowsStart(day: Date, config: Types.Config, firstDayOfWeek: number): Date {
  return monthStartsAtWeek(config)
    ? monthRowsStart(day, firstDayOfWeek)
    : monthHomeRowsStart(day, firstDayOfWeek);
}

/**
 * Whether Month opens today's month whatever day `start_date` resolves to: for no start date, and
 * for Tomorrow and Start of Week, as the editor reads them (`startDateShortcut`).
 *
 * Those two always fall in today's six weeks, but taking their month would draw another month
 * near a month's ends, without today in it on a few: Start of Week last month on a month's first
 * days, Tomorrow next month on its last day. Measured over 2026 to 2028, Start of Week resolves to
 * another month on about 36 days a year and Tomorrow on 12, and either way the date is still on
 * today's grid. Every other relative start date, `today+30`, `today-29` or `friday`, opens the
 * month holding the day it names (`monthHomeDay`).
 *
 * @param startDate - The configured `start_date`
 * @returns True where Month opens today's month
 */
export function monthOpensToday(startDate: string | undefined): boolean {
  const text = startDate === undefined || startDate === null ? '' : String(startDate);
  return text.trim() === '' || startDateShortcut(text) !== undefined;
}

/**
 * The day Month's home is the month of: the resolved start date, a fixed date or one relative to
 * today alike, so on November 20 `today+30` opens December and `today-29` October, as the other
 * layouts start on that day. Today, where `start_date` is unset, Tomorrow or Start of Week
 * (`monthOpensToday`). Under `month → start: week` the home's first row is this day's week.
 *
 * The day is also what a narrow month selects at home, where `hide_when_empty` starts counting,
 * and what the add button suggests. The other layouts' windows are untouched; a card that can
 * show Month loads both as one span (`loadConfig`), so switching at home never fetches.
 *
 * @param start - The card's first day, its resolved `start_date`
 * @param opensToday - Whether Month opens today's month (`monthOpensToday`)
 * @param now - The current moment
 * @returns The day, at local midnight
 */
export function monthHomeDay(start: Date, opensToday: boolean, now: Date): Date {
  return opensToday ? Zone.at(Zone.year(now), Zone.month(now), Zone.date(now)) : start;
}

/**
 * Whether month is one of the views the card can show (`reachableViews`), which widens its
 * load to the month's weeks.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns True when month is reachable
 */
export function reachesMonth(config: Types.Config): boolean {
  return reachableViews(config).includes('month');
}

/**
 * The configuration events are loaded with.
 *
 * Where month is not reachable, this one with `days_to_show` set to {@link loadedDaysToShow}:
 * the same object when that is already the top-level count. Everything that identifies or shapes
 * a request reads `days_to_show` off the config it is handed — the cache key, the window, the
 * fetch-side trim, the card's instance id and `hasConfigChanged` — so handing them this config
 * is what makes them load for every view at once, without any of them learning about views.
 *
 * Where month is reachable, the load also covers the month's weeks: at home the weeks of
 * Month's home month (`monthHomeDay`: the start date's, or today's), on a page the weeks of the
 * month holding the page's first day, which is the month Month draws for that page, whichever
 * layout asked for it. Under `month → start: week` the weeks start at the week holding that day
 * instead, and there are `month → weeks` of them (`monthPageRowsStart`, `monthPageDays`). So a
 * layout switch that carries a page's day lands on this same load. The
 * other reachable views keep their window from the resolved start. The result names the union of
 * the two by a concrete date and its length,
 * `start_date` as `YYYY-MM-DD`, so the request holds the weeks exactly. A page's identity and
 * cache key follow from it; home's are named by the window as configured (`loadIdentity`), so
 * they stay put while the union moves with the month and the other views' end, and name the
 * weeks under `start: week`, which draws other days from the same window. All of it is
 * counted in local calendar days.
 *
 * Never draw from it: its top-level `start_date` and `days_to_show` are the load, not any
 * view's.
 *
 * @param config - Merged configuration, defaults already applied; a page's, for a page
 * @param firstDayOfWeek - Resolved first day of the week, 0 for Sunday
 * @param home - True for the window the card opens on, false for a page
 * @param now - The moment a relative `start_date` is resolved against
 * @returns The configuration to load with
 */
export function loadConfig(
  config: Types.Config,
  firstDayOfWeek: number,
  home: boolean,
  now: Date = new Date(),
): Types.Config {
  const days = loadedDaysToShow(config);
  const views = reachableViews(config);
  // Where Grid starts with the next day before midnight, home reaches as far as it will tomorrow, all
  // day long: what Grid then shows is there, and nothing is asked for at that moment.
  const nextEnd =
    home && views.includes('grid') && gridNextDayMinute(config) !== null
      ? getTimeWindow(days, config.start_date, firstDayOfWeek, nextNoon(now)).end
      : null;
  if (!views.includes('month')) {
    if (nextEnd !== null) {
      const { start, end } = getTimeWindow(days, config.start_date, firstDayOfWeek, now);
      const load = {
        ...config,
        days_to_show: getCalendarDayDiff(start, nextEnd > end ? nextEnd : end),
      };
      // Named by the window as configured, as a month's is: a week reaches further on its last day.
      loadIdentities.set(load, { startDate: config.start_date, days, variant: '+next' });
      return load;
    }
    return !Number.isFinite(days) || days === config.days_to_show
      ? config
      : { ...config, days_to_show: days };
  }

  const window = getTimeWindow(days, config.start_date, firstDayOfWeek, now);
  const day = home
    ? monthHomeDay(window.start, monthOpensToday(config.start_date), now)
    : window.start;
  const others = views.some((view) => view !== 'month' && view !== 'year');
  // Weeks a viewer can count, or switch to whole months, load as far as any of that reaches.
  const { weeks: countable, wholeMonth } = config._shown ?? {};
  const pageDays = countable === undefined ? monthPageDays(config) : countable * 7;
  const weekRows =
    countable === undefined
      ? monthPageRowsStart(day, config, firstDayOfWeek)
      : monthRowsStart(day, firstDayOfWeek);
  const monthRows = wholeMonth ? monthHomeRowsStart(day, firstDayOfWeek) : weekRows;
  const rows = getCalendarDayDiff(monthRows, weekRows) > 0 ? monthRows : weekRows;
  const weeksEnd = addDays(weekRows, pageDays);
  const monthEnd = wholeMonth ? addDays(monthRows, MONTH_DAYS) : weeksEnd;
  const rowsEnd = getCalendarDayDiff(weeksEnd, monthEnd) > 0 ? monthEnd : weeksEnd;
  const from = others && getCalendarDayDiff(window.start, rows) > 0 ? window.start : rows;
  const end = nextEnd !== null && nextEnd > window.end ? nextEnd : window.end;
  const until = others && getCalendarDayDiff(rowsEnd, end) > 0 ? end : rowsEnd;

  const load = {
    ...config,
    start_date: getLocalDateKey(from),
    days_to_show: getCalendarDayDiff(from, until),
  };
  if (home) {
    const weeks =
      countable !== undefined
        ? `_weeks${countable}${wholeMonth ? '+month' : ''}`
        : monthStartsAtWeek(config)
          ? `_weeks${monthWeekRows(config)}`
          : '';
    loadIdentities.set(load, {
      startDate: config.start_date,
      days: others ? days : pageDays,
      variant: `_month${others ? '' : 'only'}${firstDayOfWeek}${weeks}${nextEnd === null ? '' : '+next'}`,
    });
  }
  return load;
}

/**
 * What a load's query identity and cache key are named by (`loadIdentity`): a start date, a
 * number of days, and a suffix for anything else that shapes the window.
 */
export interface LoadIdentity {
  /** `start_date` as the key names it: a date, or a relative expression. */
  readonly startDate: string | undefined;
  readonly days: number;
  /** Appended to the key; empty where the start date and days say everything. */
  readonly variant: string;
}

/** The identities of home's loads where month is reachable, by the object `loadConfig` returned. */
const loadIdentities = new WeakMap<Types.Config, LoadIdentity>();

/**
 * What names a load's query (`generateDeterministicId`) and its cache entry (`getBaseCacheKey`).
 *
 * Its own start date and days, except for home's load where month is reachable. That load names
 * its window by a concrete first day, the first row of the month home opens in, and a length
 * reaching the other views' last day, so both move as the months, and the days, pass. Named by
 * them, home's query took a new identity, and wrote a new six-week entry to `localStorage` beside
 * the last, every time; it is named by the window as configured instead, with what else shapes
 * the month's weeks (that month is reachable, with other views or alone, and the first weekday),
 * so it keeps one identity while the configuration stands, as it does where month is not
 * reachable. A stored entry for a window that has moved is then refetched into the same key,
 * because an entry's window is compared with the one asked for (`isEntryDue`). A page's load
 * starts on a date already, so it names itself.
 *
 * Read off the object `loadConfig` returned: a copy of it names its concrete window.
 *
 * @param load - A configuration from `loadConfig`
 * @returns Its identity
 */
export function loadIdentity(load: Types.Config): LoadIdentity {
  return (
    loadIdentities.get(load) ?? {
      startDate: load.start_date,
      days: load.days_to_show,
      variant: '',
    }
  );
}

//-----------------------------------------------------------------------------
// COLUMN DENSITY
//-----------------------------------------------------------------------------

/**
 * The layout the card settles on at a given width.
 *
 * `columns` is meaningful only when `view` is `'column'`; in list view it is `0`,
 * because a column count is not a thing the list layout has. Returning both lets the
 * host detect column-count changes even when the view stays `'column'`.
 *
 * `columns` counts the days drawn. With `rows` they stand in two, half of them side by side, the
 * first row one more where the number is odd ({@link daysAcross}).
 */
export interface ColumnFit {
  view: Types.EffectiveView;
  columns: number;
  rows?: 2;
  /** Whether Columns' lanes are named over their days rather than beside them. */
  namesOver?: true;
  /** Whether the layout is drawn where a dashboard falls back to List ({@link resolveColumnFitHeld}). */
  held?: true;
}

/**
 * Whether two fits draw the same layout.
 *
 * @param a - One
 * @param b - The other
 * @returns True where they do
 */
export function sameFit(a: ColumnFit, b: ColumnFit): boolean {
  return (
    a.view === b.view && a.columns === b.columns && a.rows === b.rows && a.namesOver === b.namesOver
  );
}

/** The most days side by side that Columns' lanes are named over rather than beside. */
const NAMES_OVER_DAYS = 2;

/**
 * Whether Columns names each lane in a row over its days, because beside the track that names them
 * the width has no room for two. Said by the width alone, so fewer or more days asked for never
 * change the form.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The view fitted
 * @param widthPx - Card width, measured
 * @param previous - Layout currently rendered, whose form is kept within the band; `null` if none
 * @returns True where it does
 */
function namesOverDays(
  config: Types.Config,
  view: Types.EffectiveView,
  widthPx: number,
  previous: ColumnFit | null,
): boolean {
  if (view !== 'column' || !laneFit(config, view)) return false;
  const gutter = dayColumnGutterPx(config, view);
  const line = computeColumnThresholdPxFor(config, NAMES_OVER_DAYS, view) + UI.LANE_TRACK + gutter;
  const halfBand = columnHysteresisHalfBandPx(config, view);
  const beside = previous?.view === view && !previous.namesOver;
  return widthPx < line + (beside ? -halfBand : halfBand);
}

/**
 * How many of a fit's days stand side by side.
 *
 * @param fit - The fit
 * @returns The days in its widest row
 */
export function daysAcross(fit: ColumnFit): number {
  return fit.rows ? Math.ceil(fit.columns / 2) : fit.columns;
}

/**
 * Whether days that one row has no room for take a second (`agenda.day_cards.arrange`). Only on a
 * card that grows with its events: one with a height, a cap or an events area of a height of its own,
 * or whose host gives it one, scrolls a single row. Said by the configuration and the host alone,
 * never by how tall the days come out.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The view fitted
 * @returns True where they do
 */
export function stacksDays(config: Types.Config, view: Types.EffectiveView): boolean {
  if (view !== 'column' || config._shown?.hosted) return false;
  const block = blockValues(config, view) as Types.ColumnOverrides | undefined;
  if (block?.arrange !== 'two_rows') return false;
  const { height, max } = resolveCardSize(config, view);
  const unset = (value: unknown, none: string): boolean =>
    value === undefined || value === null || value === '' || value === none;
  return (
    height === 'auto' &&
    max === 'none' &&
    unset(resolveViewOption(config, 'height', view), 'auto') &&
    unset(resolveViewOption(config, 'max_height', view), 'none')
  );
}

// Closed-form inverse of `computeColumnThresholdPxFor`; the epsilon protects exact
// boundaries from floating-point underflow. Removing it is invisible through
// `fittedColumns`, the only caller, behind both `resolveColumnFit` and `columnFitCrams`: an
// underflowed count stops matching
// `previousColumns`, so the hysteresis re-fit recomputes from a shifted width and
// lands back on the same number — measured at 0 divergent over 481,915 widths derived
// from exact column boundaries, against a control mutating this same expression that
// diverged on 41,307. No test can kill the epsilon because there is nothing to
// observe, so keep it on the arithmetic's own merits: a caller added without that
// re-fit would drop a column at an exact boundary.
function fitColumns(config: Types.Config, widthPx: number, view: Types.EffectiveView): number {
  const gutter = dayColumnGutterPx(config, view);
  const unit = resolveMinDayWidth(config, view) + gutter;

  if (unit <= 0) {
    return 0;
  }

  const beside = (days?: number): number =>
    Math.floor(
      (widthPx -
        COLUMN_CARD_PADDING_PX +
        gutter -
        dayColumnViewOverheadPx(config, view, gutter, days)) /
        unit +
        1e-9,
    );
  // One or two of Columns' days stand without the track naming its lanes; more of them need it.
  const fitted = Math.max(beside(), Math.min(NAMES_OVER_DAYS, beside(NAMES_OVER_DAYS)));

  return Math.max(0, Math.min(layoutDays(config, view), fitted));
}

// Clamped half-band so adjacent column-count thresholds cannot overlap.
function columnHysteresisHalfBandPx(
  config: Types.Config,
  view: Types.EffectiveView = 'column',
): number {
  const spacing = resolveMinDayWidth(config, view) + dayColumnGutterPx(config, view);

  return Math.max(0, Math.min(VIEW_SWITCH_HYSTERESIS_PX / 2, (spacing - 1) / 2));
}

/**
 * Resolves the layout — view and column count — for a measured width.
 *
 * Day-column views render as many columns as the width carries, never more than
 * `days_to_show` and never fewer than `min_days_to_show`; below that floor
 * `min_days_fallback` decides between falling back to the list layout and holding
 * the floor with columns narrower than the configured minimum, which an open to-do sidebar
 * always does ({@link holdsDays}). Grid's lanes never send it to the
 * list: one day is drawn, and they scroll (`dayLanesScrollPx`).
 *
 * Hysteresis applies to width: growing costs half a band, shrinking is granted half a
 * band, and widths inside a band hold the current layout. Column-count changes are
 * render-side only and must not become fetch-time behavior.
 *
 * @param requestedView - The configured view
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param previous - Layout currently rendered, `null` if none is confirmed
 * @param formOf - The layout whose place for the lanes' names is kept, `previous` unless given
 * @returns The layout to render
 */
export function resolveColumnFit(
  requestedView: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  previous: ColumnFit | null,
  formOf = previous,
): ColumnFit {
  const days = layoutDays(config, requestedView);

  if (!VIEWS_WITH_WIDTH_FALLBACK.has(requestedView)) {
    return { view: requestedView, columns: 0 };
  }

  if (requestedView === 'column' && config._shown?.low) return { view: 'list', columns: 0 };

  // Optimistic before the first measurement to avoid flashing the fallback.
  if (measuredWidthPx === null || measuredWidthPx <= 0) {
    return { view: requestedView, columns: days };
  }

  const floor = Math.min(resolveMinDaysToShow(config, requestedView), days);
  const across = fittedColumns(requestedView, config, measuredWidthPx, previous);
  const drawn = daysDrawn(requestedView, config, across);
  const names = namesOverDays(config, requestedView, measuredWidthPx, formOf) && {
    namesOver: true as const,
  };

  if (drawn >= floor) {
    return { view: requestedView, columns: drawn, ...(drawn > across && { rows: 2 }), ...names };
  }

  if (holdsDays(config, requestedView)) {
    return { view: requestedView, columns: floor, ...names };
  }
  return lanesMayScroll(config, requestedView) &&
    (config._shown?.besideLists === true ||
      plainGridDayFits(config, measuredWidthPx, previous?.view === requestedView))
    ? { view: requestedView, columns: 1 }
    : { view: 'list', columns: 0 };
}

/**
 * The days a number of columns side by side makes: those, or twice as many in two rows.
 *
 * @param view - The day-column view being fitted
 * @param config - Merged configuration, defaults already applied
 * @param across - The columns that fit
 * @returns The days, never more than the layout has
 */
function daysDrawn(view: Types.EffectiveView, config: Types.Config, across: number): number {
  return Math.min(stacksDays(config, view) ? 2 * across : across, layoutDays(config, view));
}

/**
 * The columns a measured width carries at `min_day_width`, with the hysteresis band held
 * against the layout on screen: growing costs half a band, shrinking is granted half a band.
 *
 * @param view - The day-column view being fitted
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, measured
 * @param previous - Layout currently rendered, `null` if none is confirmed
 * @returns How many columns fit, before the floor and `days_to_show` are applied
 */
function fittedColumns(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number,
  previous: ColumnFit | null,
): number {
  const shown = previous && previous.view === view ? previous : null;
  // All the days in two rows stay as they are until one row holds them: any number of columns in
  // between is the one on screen.
  const least = shown ? daysAcross(shown) : 0;
  const most =
    shown?.rows && shown.columns === layoutDays(config, view) ? shown.columns - 1 : least;
  const halfBand = columnHysteresisHalfBandPx(config, view);
  const raw = fitColumns(config, measuredWidthPx, view);

  // A `null` previous layout uses the enter threshold; otherwise a card could qualify
  // for a column it has never been wide enough for.
  if (raw > most) return fitColumns(config, measuredWidthPx - halfBand, view);
  if (raw < least) return fitColumns(config, measuredWidthPx + halfBand, view);
  return raw;
}

/**
 * Whether a day-column view on screen is crammed: holding its `min_days_to_show` floor with
 * columns narrower than `min_day_width` would be, which `min_days_fallback: cramp` does, and
 * Grid's one day whose lanes are more than fit (`lanesMayScroll`).
 * Asked with the layout on screen as `resolveColumnFit`'s previous layout, so it answers for the
 * layout drawn, inside the same hysteresis band. Its days then keep `min_day_width` and scroll
 * sideways (`ScrollController.daysScroll`, backlog item 663).
 *
 * @param view - The day-column view on screen
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param current - Layout currently rendered
 * @returns Whether the view is crammed
 */
export function columnFitCrams(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  current: ColumnFit,
): boolean {
  if (!VIEWS_WITH_WIDTH_FALLBACK.has(view) || current.view !== view) return false;
  if (measuredWidthPx === null || measuredWidthPx <= 0) return false;
  if (!holdsDays(config, view) && !lanesMayScroll(config, view)) return false;

  const floor = Math.min(resolveMinDaysToShow(config, view), layoutDays(config, view));
  // One day the lists leave less than its width takes what there is, as nothing is beside it to scroll to.
  if (floor === 1 && config._shown?.besideLists && !laneFit(config, view)) return false;
  return daysDrawn(view, config, fittedColumns(view, config, measuredWidthPx, current)) < floor;
}

/**
 * Whether the to-do lists leave a day-column view less than its form: crammed beside them
 * ({@link columnFitCrams}), except for Grid's one day, whose lanes scroll. Two whole lanes are enough
 * for it where the lists are widened; lists that open by themselves leave more than half of them. A
 * Grid of several days left with one is crammed as ever.
 *
 * @param view - The day-column view
 * @param config - Merged configuration, defaults already applied
 * @param calendarPx - The width beside the lists
 * @param current - Layout currently rendered
 * @param unasked - Whether the lists open by themselves
 * @returns True where the lists would cram it
 */
export function cramsBesideLists(
  view: Types.EffectiveView,
  config: Types.Config,
  calendarPx: number,
  current: ColumnFit,
  unasked = false,
): boolean {
  if (!columnFitCrams(view, config, calendarPx, current)) return false;
  const lanes = laneFit(config, view)?.count ?? 0;
  if (!lanesMayScroll(config, view) || layoutDays(config, view) !== 1 || lanes < 2) return true;
  const least = unasked ? Math.max(2, Math.floor(lanes / 2) + 1) : 2;
  return dayLanesWhole(config, calendarPx, lanes) < least;
}

/**
 * Whether a width has room for a number of days side by side, however many the layout is asked for,
 * with the band a layout on screen keeps on either side of the line.
 *
 * @param view - The day-column view
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param days - The number
 * @param held - Whether it had the room when last asked
 * @returns True where it has
 */
export function hasRoomForDays(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  days: number,
  held: boolean,
): boolean {
  const halfBand = columnHysteresisHalfBandPx(config, view);
  const line = computeColumnThresholdPxFor(config, days, view) + (held ? -halfBand : halfBand);
  return measuredWidthPx !== null && measuredWidthPx >= line;
}

/**
 * The layout a view gets when it is picked in the view switcher at this width, or brought
 * back by a reset.
 *
 * The layout a fresh load draws, wherever a fresh load draws the view at all. Where it would
 * fall back to the list, the view gets the hysteresis band a view on screen keeps, at its
 * floor. Judging a pick by the entry threshold alone made the switcher refuse a layout the
 * card had been drawing a moment earlier: a card left inside the band by a narrowing window
 * kept its columns, and once switched away could not switch back. A pick is the user asking
 * for the view, so the view is granted the same margin as keeping it. Its days are not:
 * judging those as though every configured day were on screen too drew a day more than a
 * fresh load, which a fresh load at that width has no room for: a seven-day grid on a 374px
 * phone opened on two days and came back from the list, or from a reset, with three. The
 * band is narrower than a day, so where only it admits the view the floor is all it admits.
 * Either way the fit after the next measurement at that width agrees, because that starts
 * from the same layout. Before any measurement there is no layout to start from, so the
 * card fits a pick by this rule again at the first one.
 *
 * @param view - The view picked
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param drawn - Layout currently rendered, where the pick may be of the same view: the names of
 *   its lanes then stay where they are
 * @returns The layout to render
 */
export function resolveColumnFitIfPicked(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  drawn: ColumnFit | null = null,
): ColumnFit {
  const fresh = resolveColumnFit(view, config, measuredWidthPx, null, drawn);
  if (fresh.view === view) return fresh;

  return resolveColumnFit(
    view,
    config,
    measuredWidthPx,
    { view, columns: layoutDays(config, view) },
    drawn,
  );
}

/**
 * The layout the editor's preview draws of the one being edited, where a card that size falls back
 * to List: its fewest days, which scroll sideways once they are too narrow to read
 * ({@link heldDayWidth}).
 *
 * @param view - The view edited
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @returns The layout to render, always of that view
 */
export function resolveColumnFitHeld(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
): ColumnFit {
  const fit = resolveColumnFit(view, config, measuredWidthPx, null);
  if (fit.view === view) return fit;
  return {
    view,
    columns: Math.min(resolveMinDaysToShow(config, view), layoutDays(config, view)),
    ...(measuredWidthPx !== null &&
      namesOverDays(config, view, measuredWidthPx, null) && { namesOver: true }),
    held: true,
  };
}

/** How much of the days' room one of them takes at most beside an open to-do sidebar. */
const DAY_BESIDE_LISTS = 0.8;

/**
 * The width each day of a crammed layout keeps as its days scroll sideways: `min_day_width`, and beside
 * an open to-do sidebar no more than leaves part of the next one in view, so that there is one is seen.
 *
 * @param view - Columns or Grid
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - The layout's width
 * @param fit - The layout on screen
 * @returns The width in pixels, or `0` where its days fit (`columnFitCrams`)
 */
export function crammedDayWidth(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  fit: ColumnFit,
): number {
  if (measuredWidthPx === null || !columnFitCrams(view, config, measuredWidthPx, fit)) return 0;
  const least = resolveMinDayWidth(config, view);
  if (!config._shown?.besideLists) return least;
  const gutter = dayColumnGutterPx(config, view);
  const beside = fit.namesOver ? 0 : dayColumnViewOverheadPx(config, view, gutter);
  const room = measuredWidthPx - COLUMN_CARD_PADDING_PX - beside;
  return Math.min(least, Math.floor(room * DAY_BESIDE_LISTS));
}

/** The narrowest a day of a held layout is drawn, in pixels, where `min_day_width` is wider. */
const HELD_DAY_PX = 100;

/**
 * The width each day of a held layout keeps as its days scroll sideways, `0` while they fit.
 *
 * @param view - Columns or Grid
 * @param config - Merged configuration, defaults already applied
 * @param measuredWidthPx - Card width, `null` before the first measurement
 * @param fit - The layout held
 * @returns The width in pixels
 */
export function heldDayWidth(
  view: Types.EffectiveView,
  config: Types.Config,
  measuredWidthPx: number | null,
  fit: ColumnFit,
): number {
  if (measuredWidthPx === null || measuredWidthPx <= 0) return 0;
  const least = Math.min(resolveMinDayWidth(config, view), HELD_DAY_PX);
  const gutter = dayColumnGutterPx(config, view);
  const room =
    measuredWidthPx -
    COLUMN_CARD_PADDING_PX +
    gutter -
    (fit.namesOver ? 0 : dayColumnViewOverheadPx(config, view, gutter));
  return room < fit.columns * (least + gutter) ? least : 0;
}

/**
 * Resolves the layout for a freshly measured width, given the previous measurement.
 *
 * The optimistic pre-measurement answer must not seed hysteresis. A `null`
 * `previousMeasuredWidthPx` means no measurement has confirmed the current layout.
 *
 * @param requestedView - The configured view
 * @param config - Merged configuration, defaults already applied
 * @param previousMeasuredWidthPx - Width at the previous measurement, `null` if none
 * @param measuredWidthPx - The width just measured
 * @param previous - Layout currently rendered
 * @returns The layout to render
 */
export function resolveColumnFitOnMeasurement(
  requestedView: Types.EffectiveView,
  config: Types.Config,
  previousMeasuredWidthPx: number | null,
  measuredWidthPx: number,
  previous: ColumnFit,
): ColumnFit {
  return resolveColumnFit(
    requestedView,
    config,
    measuredWidthPx,
    previousMeasuredWidthPx === null ? null : previous,
  );
}

/**
 * Index of the first grouped day to draw when only `count` day columns fit.
 *
 * Shedding from the end hid today whenever the range began earlier: a `start_of_week` grid
 * on a phone drew Monday and Tuesday on a Wednesday, with nothing to say the rest existed.
 * So the visible window starts at today, and moves back only as far as it must to stay full
 * when the range ends sooner. A range entirely in the future keeps its earliest days, and one
 * entirely in the past its latest — the same rule both times: the window as close to today as
 * the range allows. Nothing here needs the days to be consecutive, so the sparse list column
 * view groups without `show_empty_days` works the same way.
 *
 * Compared by local calendar day, against the start of today rather than the current
 * instant: a day's `timestamp` is a moment inside that day, so a comparison with `now` would
 * skip today itself for the rest of the day after that moment.
 *
 * @param days - Grouped days, oldest first
 * @param count - Day columns that fit
 * @param now - The current instant
 * @returns Index into `days` of the first day to draw
 */
export function visibleDayWindowStart(
  days: ReadonlyArray<Pick<Types.EventsByDay, 'timestamp'>>,
  count: number,
  now: Date,
): number {
  if (count <= 0 || count >= days.length) {
    return 0;
  }

  const startOfToday = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now)).getTime();
  const firstFromToday = days.findIndex((day) => day.timestamp >= startOfToday);

  return Math.min(firstFromToday === -1 ? days.length : firstFromToday, days.length - count);
}

//-----------------------------------------------------------------------------
// WIDTH BANDS
//-----------------------------------------------------------------------------

/** One rung of the column staircase. */
export interface ColumnLayoutBand {
  /** The days drawn, in two rows where `rows` says so. */
  columns: number;
  rows?: 2;
  minWidthPx: number;
}

/** The layouts a configuration produces across every card width, widest first. */
export interface ColumnLayoutBands {
  bands: ReadonlyArray<ColumnLayoutBand>;
  /** Below this width Grid's one day scrolls its lanes sideways; absent where they always fit. */
  lanesScrollBelowPx?: number;
  fallback: Types.ColumnMinDaysFallback;
  fallbackBelowPx: number;
  /** The days held there where `fallback` is `cramp`. */
  heldDays: number;
  hysteresisPx: number;
}

/**
 * Describes every layout a configuration can settle on, by card width.
 *
 * The editor renders this as a table using the same arithmetic as `resolveColumnFit`.
 *
 * Thresholds are the **entering** ones — the width a card must reach to gain a
 * layout. The sticky band on the way back down is exposed separately as
 * `hysteresisPx`.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns Bands widest first, plus what happens below the narrowest
 */
export function describeColumnLayoutBands(
  config: Types.Config,
  view: Types.EffectiveView = 'column',
): ColumnLayoutBands {
  const days = configuredDays(config, view);
  const floor = Math.min(resolveMinDaysToShow(config, view), days);
  const halfBand = columnHysteresisHalfBandPx(config, view);

  const least = (across: number): number =>
    Math.ceil(computeColumnThresholdPxFor(config, across, view) + halfBand);
  const bands: ColumnLayoutBand[] = [{ columns: days, minWidthPx: least(days) }];
  let narrowest = days;
  if (stacksDays(config, view)) {
    for (let across = Math.ceil(days / 2); across > 0 && across < days; across--) {
      const columns = Math.min(days, 2 * across);
      if (columns < floor) break;
      bands.push({ columns, rows: 2, minWidthPx: least(across) });
      narrowest = across;
    }
  } else {
    for (let columns = days - 1; columns >= floor; columns--) {
      bands.push({ columns, minWidthPx: least(columns) });
      narrowest = columns;
    }
  }

  // Lanes never send Grid to the list: below what they need, one day scrolls them, down to the
  // width of a day without lanes.
  if (lanesMayScroll(config, view)) {
    const beside = computeColumnThresholdPxFor(config, 1, view) - resolveMinDayWidth(config, view);
    const plainPx = Math.ceil(ownDayWidth(config, view) + beside + VIEW_SWITCH_HYSTERESIS_PX / 2);
    const lanesPx = Math.ceil(
      laneFit(config, view)!.count * dayLanePx(config, false).fits + beside,
    );
    const scrolls = lanesPx > plainPx;
    bands[bands.length - 1] = { columns: 1, minWidthPx: scrolls ? lanesPx : plainPx };
    return {
      bands,
      ...(scrolls && { lanesScrollBelowPx: lanesPx }),
      fallback: 'list',
      fallbackBelowPx: plainPx,
      heldDays: floor,
      hysteresisPx: halfBand,
    };
  }

  return {
    bands,
    fallback: resolveMinDaysFallback(config, view),
    fallbackBelowPx: least(narrowest),
    heldDays: floor,
    hysteresisPx: halfBand,
  };
}

//-----------------------------------------------------------------------------
// FIT AT A WIDTH
//-----------------------------------------------------------------------------

/**
 * The widths a month changes form at: seven days of `month → min_day_width` and the card's inset
 * keep it wide, which at the default is the one wide line (`WideLine.WIDE_LINE`). An author's own
 * `min_day_width` moves Month's line and no other layout's. Week numbers never move it: a wide
 * month sets them in its first day's corner, and a narrow one takes their gutter from its days.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns Month's line
 */
export function monthWideLine(config: Types.Config): WideLine.WideLine {
  return WideLine.wideLineFrom(
    7 * resolveMonthOption(config, 'min_day_width') + UI.TOOLBAR_ROW_INSET.month,
  );
}

/**
 * What one layout draws at a card width on a fresh load:
 *
 * - `days`: that many days, in its own layout (List draws its own count at every width);
 * - `narrower`: that many days, held at `min_day_width` and scrolling sideways
 *   (`min_days_fallback: cramp`);
 * - `list`: List in its place, with List's own count of days;
 * - `month`: a month, in the form given.
 *
 * Where the list drawn, List itself or the one a layout falls back to, draws lanes, `lanes` says
 * how: side by side, or scrolling sideways ({@link ListLaneMode}). Under `lanes_fallback: list` a
 * list too narrow for its lanes draws none, and carries no `lanes`.
 */
export type LayoutFit =
  | {
      readonly kind: 'days' | 'narrower' | 'list';
      readonly days: number;
      readonly lanes?: 'matrix' | 'scroll';
    }
  | { readonly kind: 'month'; readonly form: MonthCardForm | 'day_list' };

/**
 * The list's lanes at a width on a fresh load, for a {@link LayoutFit}: how they are drawn, or
 * nothing where the list draws none.
 *
 * @param config - Merged configuration, defaults already applied
 * @param widthPx - The card's width, in CSS pixels
 * @returns The `lanes` member, or an empty object
 */
function listLanesAt(config: Types.Config, widthPx: number): { lanes?: 'matrix' | 'scroll' } {
  const mode = resolveListLaneMode(config, widthPx, null);
  return mode === 'matrix' || mode === 'scroll' ? { lanes: mode } : {};
}

/**
 * What one layout draws at a card width on a fresh load, from the same widths the editor's tables
 * list ({@link describeColumnLayoutBands}, {@link monthWideLine}). A card already on screen
 * keeps its layout a little past each width (the tables' notes), so this is the first draw, which
 * is what a card shows when a dashboard opens at that width.
 *
 * @param config - Merged configuration, defaults already applied
 * @param view - The layout
 * @param widthPx - The card's width, in CSS pixels
 * @returns What it draws
 */
export function fitAtWidth(
  config: Types.Config,
  view: Types.EffectiveView,
  widthPx: number,
): LayoutFit {
  if (view === 'month') {
    return {
      kind: 'month',
      form:
        monthMode(config) === 'day_list'
          ? 'day_list'
          : WideLine.isWideAt(widthPx, false, monthWideLine(config))
            ? 'wide'
            : 'narrow',
    };
  }
  if (!VIEWS_WITH_WIDTH_FALLBACK.has(view)) {
    return { kind: 'days', days: configuredDays(config, view), ...listLanesAt(config, widthPx) };
  }
  const { bands, fallback, lanesScrollBelowPx, fallbackBelowPx, heldDays } =
    describeColumnLayoutBands(config, view);
  const band = bands.find((candidate) => widthPx >= candidate.minWidthPx);
  if (band !== undefined) return { kind: 'days', days: band.columns };
  const besideLists = config._shown?.besideLists === true;
  if (lanesScrollBelowPx !== undefined && (besideLists || widthPx >= fallbackBelowPx)) {
    return { kind: 'days', days: 1, lanes: 'scroll' };
  }
  return fallback === 'cramp' || besideLists
    ? { kind: 'narrower', days: heldDays }
    : { kind: 'list', days: configuredDays(config, 'list'), ...listLanesAt(config, widthPx) };
}
