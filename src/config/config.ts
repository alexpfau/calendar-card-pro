/**
 * Configuration module for Calendar Card Pro
 */

import * as Constants from './constants';
import * as Migrate from './migrate';
import { toMinuteStep } from './minute-step';
import * as Profiles from './profiles';
import { simpleAgenda, twoDayGrid } from './starter-recipes';
import { NO_TODOS, type TodoSetup, resolveTodoSetup } from './todo-config';
import * as Types from './types';
import { DRAWN_VIEWS } from './views';
import { isTodoListId } from '../todos/id';
import * as Helpers from '../utils/helpers';
import * as Logger from '../utils/logger';
import { normalizeVisibility } from '../utils/visibility';
import { filterMatchOf } from '../utils/word-match';

//-----------------------------------------------------------------------------
// CORE CONFIGURATION
//-----------------------------------------------------------------------------

/**
 * The configuration format the editor and the card picker write: a block per layout holding a block
 * per mode (`config/v8/`). Version 7 nests calendars and lists under `profiles:` (backlog item 821,
 * `config/migrate.ts`). Version 6 changed no option's shape: it marks a card whose calendars the
 * editor has checked for the event details v6 shows (`hidden-details.ts` in the editor).
 */
export const CURRENT_CONFIG_VERSION = 8;

/** Internal metadata recording the calendars prefilled by the By card stub, not a card option. */
export const PICKER_CALENDAR_KEY = '_ccp_picker_calendar';

export const DEFAULT_CONFIG: Types.Config = {
  config_version: undefined,
  entities: [],
  view: 'list',
  start_date: undefined,
  days_to_show: 3,
  scroll: 'auto',
  compact_days_to_show: undefined,
  compact_events_to_show: undefined,
  compact_events_complete_days: false,
  event_order: 'earliest_first',
  skip_first_events: undefined,
  show_empty_days: false,
  show_empty_today: false,
  hide_when_empty: false,
  empty_day_text: undefined,
  filter_duplicates: false,
  duplicate_accent_color: undefined,
  split_multiday_events: false,
  multiday_banners: true,
  lanes: false,
  // List's: a lane's column holds a full row of text, and at 112px a time range such as
  // "12:00 - 13:30" keeps to one line beside its clock, where at 96px nearly every one broke in
  // two on a phone. Grid has a default of its own, 40px (`TIME_GRID_DEFAULT_OVERRIDES`).
  min_lane_width: 112,
  lanes_fallback: 'scroll',
  // Drawn only on a card with to-do lists, where a list shows on calendar days.
  day_line: 'auto',
  event_type: 'all',
  language: undefined,

  title: undefined,
  title_font_size: undefined,
  title_color: undefined,

  now_next: false,
  now_next_font_size: undefined, // 1.5 times event_font_size

  background_color: 'var(--ha-card-background)',
  // The theme's primary color, so a calendar nobody colored and the today tile, and through it
  // the week-number pills and the week separators, take a custom theme's accent instead of a
  // fixed blue. The
  // fallback is the card's former default, for a host that defines no --primary-color. Kept
  // as literals rather than a shared constant: check:docs reads these defaults as source text.
  accent_color: 'var(--primary-color, #03a9f4)',
  vertical_line_width: '2px',
  day_spacing: '10px',
  // Zero keeps a day's events together in one block, the card's own look. A length here
  // separates every event of a day from the next, in list and column view.
  event_gap: '0px',
  event_spacing: '4px',
  additional_card_spacing: '0px',
  height: 'auto',
  max_height: 'none',
  // The whole card's, title and toolbar included. `auto` is each layout's own height, and unset is a
  // height of the card's own (`utils/default-height.ts`).
  card_height: undefined,
  card_max_height: 'none',
  // A List card's while it is compact; unset, each takes the card's own above.
  compact_card_height: undefined,
  compact_card_max_height: undefined,

  first_day_of_week: 'system',
  show_week_numbers: null,
  show_current_week_number: true,
  week_number_font_size: '12px',
  // Unset, the pill is drawn as today's tile is, in the stylesheet: a wash of
  // today_indicator_color with its number in a deeper shade. A recipe with browser tiers
  // cannot live in a default string. See `.week-number` in styles.ts.
  week_number_color: undefined, // Inherit from the tile's ink, or a shade of a set background
  week_number_background_color: undefined, // Inherit from the tile's wash
  // Unset, a layout drawing lanes draws a quiet rule between days (`ViewConfig.daySeparatorRule`).
  day_separator_width: undefined,
  day_separator_color: 'var(--secondary-text-color)',
  week_separator_width: '0px',
  week_separator_color: undefined, // Inherit from week_number_background_color
  month_separator_width: '0px',
  month_separator_color: 'var(--primary-text-color)',
  month_separator_label: false,
  month_separator_label_color: undefined, // Inherit from month_separator_color
  month_separator_label_font_size: '12px',
  // The card's rule between parts of one whole, as Month's cells and Grid's hour lines.
  lane_separator_width: '1px',
  lane_separator_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',

  today_indicator: 'tile',
  today_indicator_position: '15% 50%',
  today_indicator_color: 'var(--primary-color, #03a9f4)',
  today_indicator_size: '6px',

  date_vertical_alignment: 'middle',
  weekday_font_size: '14px',
  weekday_color: 'var(--primary-text-color)',
  day_font_size: '26px',
  day_color: 'var(--primary-text-color)',
  show_month: true,
  month_font_size: '12px',
  month_color: 'var(--primary-text-color)',
  secondary_calendar: undefined, // No second date
  weekend_weekday_color: undefined, // Inherit from weekday_color
  weekend_day_color: undefined, // Inherit from day_color
  weekend_month_color: undefined, // Inherit from month_color
  today_weekday_color: undefined, // Inherit from weekday_color or weekend_weekday_color
  today_day_color: undefined, // Inherit from day_color or weekend_day_color
  today_month_color: undefined, // Inherit from month_color or weekend_month_color,
  today_date_scale: 1,
  today_date_font_weight: 'default',
  past_date_scale: 1,
  past_date_font_weight: 'default',
  past_date_opacity: 100,

  event_background_opacity: 0,
  past_event_opacity: 60,
  show_past_events: false,
  show_countdown: false,
  show_countdown_allday: true,
  countdown_exact_days: false,
  // No limit: every upcoming event counts down, as before the option existed.
  countdown_max_days: undefined,
  show_time_left: false,
  show_progress_bar: false,
  show_now_indicator: true,
  // The card's color for "now": a running event's time in list and column view, and Grid's now
  // indicator. Emerald, to sit with the card's own colors rather than with the theme's error red;
  // a view block's own now_color sets it for that view alone. Every view draws it mixed toward
  // the theme's text color (the now ink, `.event-now` in the stylesheet), never raw.
  now_color: '#34d399',
  progress_bar_color: 'var(--secondary-text-color)',
  // Three quarters of the time text: every bar carries the time font size, so `em` follows
  // it in both placements, whatever font size `time_font_size` holds.
  progress_bar_height: '0.75em',
  // Deliberately absent: each progress-bar placement supplies its own width fallback.
  progress_bar_width: undefined,
  // Top alignment keeps icons level with the first line when text wraps.
  event_icon_vertical_alignment: 'top',
  event_font_size: '14px',
  event_color: 'var(--primary-text-color)',
  empty_day_color: 'var(--primary-text-color)',
  show_time: true,
  show_labels: true,
  time_position: 'below',
  show_single_allday_time: true,
  show_multiday_allday_time: true,
  allday_badge: 'off',
  allday_badge_style: 'subtle',
  allday_badge_color: 'accent',
  time_24h: 'system',
  time_two_digit_hours: false,
  show_end_time: true,
  show_duration: false,
  time_font_size: '12px',
  time_color: 'var(--secondary-text-color)',
  time_icon_size: '14px',
  time_max_lines: 0,
  show_location: true,
  show_location_allday: true,
  remove_location_country: false,
  location_font_size: '12px',
  location_color: 'var(--secondary-text-color)',
  location_icon_size: '14px',
  location_max_lines: 0,
  show_description: false,
  show_description_allday: true,
  title_max_lines: 0,
  scroll_long_titles: false,
  description_max_lines: 0,
  description_font_size: '12px',
  description_color: 'var(--secondary-text-color)',
  description_icon_size: '14px',

  // The weather entity every layout draws from; each layout's `weather:` says how, off until it
  // does (`resolveViewWeather`).
  weather_entity: undefined,

  // Weather. `color` is deliberately absent so each placement can use its own fallback;
  // adding a default would be written to YAML by the editor and become indistinguishable
  // from a user choice.
  weather: {
    entity: undefined,
    position: 'date',
    date: {
      show_conditions: true,
      show_high_temp: true,
      show_low_temp: false,
      show_uv_index: false,
      uv_index_threshold: 0,
      icon_size: '14px',
      font_size: '12px',
    },
    event: {
      show_conditions: true,
      show_temp: true,
      show_uv_index: false,
      uv_index_threshold: 0,
      daily_forecast_fallback: true,
      own_line: false,
      max_lines: 0,
      icon_size: '14px',
      font_size: '12px',
    },
  },

  tap_action: { action: 'none' },
  hold_action: { action: 'none' },
  day_tap_action: { action: Constants.OPEN_DAY_ACTION },
  // A tap on an event opens it, in every layout: a month's weeks show little more than each title,
  // and nowhere else does one event open. `none` turns it off, leaving the tap to `tap_action`.
  event_tap_action: { action: Constants.EVENT_DETAILS_ACTION },
  event_hold_action: { action: 'none' },
  open_links: false,
  allow_event_edit: true,
  allow_event_delete: true,
  // Five minutes, as `minute-step.ts` › `DEFAULT_MINUTE_STEP`: written out, since `check:docs` reads
  // this table as text.
  minute_step: 5,
  hover_highlight: true,
  press_animation: true,

  // The toolbar ships hidden; shown, it draws what anyone looking at a calendar needs: every
  // control on except `reset`, which is for a screen several people share, and `overlay`. Elsewhere
  // a layout picked on the switcher is a preference, which a lit reset button would keep presenting
  // as something to undo. v5 is the first release with a toolbar, so these are its first defaults.
  // `search`, the first control added after it, is on as well, by the maintainer's choice: it
  // comes with date navigation, which it needs to open a match's day, so a toolbar that pages
  // gains a magnifier on update, and `search: false` takes it off again. `overlay`, added in v6.1,
  // ships off, so no toolbar gains its button on update.
  toolbar: {
    show: false,
    navigation: true,
    add_event: true,
    view_switcher: true,
    view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
    mode_button: 'auto',
    reset: false,
    refresh: true,
    search: true,
    overlay: false,
    legend: 'menu',
    size: 'normal',
    buttons: [],
  },

  overlay: undefined,

  refresh_interval: Constants.CACHE.DEFAULT_DATA_REFRESH_MINUTES,
  refresh_on_navigate: true,

  list: undefined,
  column: undefined,
  time_grid: undefined,
  month: undefined,
};

//-----------------------------------------------------------------------------
// CONFIGURATION UTILITIES
//-----------------------------------------------------------------------------

/**
 * Coerces a raw configuration value into a usable number.
 *
 * Empty editor values, `null` and non-numeric YAML must not collapse numeric options
 * to zero.
 *
 * @param value - Raw value taken from the user configuration
 * @param minimum - Smallest value that should be treated as valid
 * @returns The numeric value, or `undefined` when it cannot be used
 */
export function toValidNumber(value: unknown, minimum = 0): number | undefined {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

  if (typeof parsed !== 'number' || !Number.isFinite(parsed) || parsed < minimum) {
    return undefined;
  }

  return parsed;
}

/**
 * Parses a finite percentage without treating a clear or boolean as zero.
 *
 * @param value - Raw YAML or selector value
 * @returns A number from 0 through 100, or undefined
 */
export function toValidPercentage(value: unknown): number | undefined {
  const parsed = toValidNumber(value);
  return parsed !== undefined && parsed <= 100 ? parsed : undefined;
}

/**
 * The weights the editor names, as Home Assistant's own tokens, so a theme's weights carry
 * through. `normal` is CSS's word for `regular`.
 */
const NAMED_FONT_WEIGHTS: Readonly<Record<string, string>> = {
  light: 'var(--ha-font-weight-light, 300)',
  regular: 'var(--ha-font-weight-normal, 400)',
  normal: 'var(--ha-font-weight-normal, 400)',
  medium: 'var(--ha-font-weight-medium, 500)',
  bold: 'var(--ha-font-weight-bold, 700)',
};

/**
 * A date's font weight option as CSS: a name from {@link NAMED_FONT_WEIGHTS}, in any case, or
 * a number from 1 to 1000, the range CSS accepts.
 *
 * @param value - Raw YAML or selector value
 * @returns The CSS value; `''` for `default`, which leaves the card's own weights; `undefined`
 *   for anything else
 */
export function toFontWeightCss(value: unknown): string | undefined {
  const word = typeof value === 'string' ? value.trim().toLowerCase() : value;
  if (word === 'default') return '';
  if (typeof word === 'string' && Object.prototype.hasOwnProperty.call(NAMED_FONT_WEIGHTS, word)) {
    return NAMED_FONT_WEIGHTS[word];
  }

  const number = toValidNumber(word, 1);
  return number !== undefined && number <= 1000 ? String(number) : undefined;
}

/**
 * Reports invalid past-content opacity at the configuration or editor write boundary.
 *
 * @param value - Raw value; missing, null and blank values mean clear
 * @param path - Option path used in the diagnostic
 */
export function validatePastEventOpacity(value: unknown, path = 'past_event_opacity'): void {
  if (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    toValidPercentage(value) !== undefined
  ) {
    return;
  }
  Logger.warn(`Ignoring "${path}": expected a finite percentage from 0 to 100.`);
}

/**
 * The week-number pill's colors and the week separator's, unset by default so that they follow
 * today's tile. Only text can be a color: unquoted in YAML, `333333` arrives as a number and
 * `yes` as a boolean.
 */
export const WEEK_MARK_COLOR_OPTIONS = [
  'week_number_color',
  'week_number_background_color',
  'week_separator_color',
] as const;

/**
 * A week mark's color as it is drawn: the text written, or `undefined`, drawn as unset, where
 * nothing is written or what is written is not text. {@link validateWeekMarkColor} reports the
 * second.
 *
 * @param value - The option's value as written
 * @returns The color, or `undefined`
 */
export function weekMarkColor(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/**
 * Reports a week mark's color that is not text, which the card draws as unset.
 *
 * @param value - Raw value; missing and null values mean unset
 * @param path - Option path used in the diagnostic, `column.week_separator_color` in a view block
 */
export function validateWeekMarkColor(value: unknown, path: string): void {
  if (value === undefined || value === null || typeof value === 'string') {
    return;
  }
  Logger.warn(
    `Invalid ${path} ${JSON.stringify(value)}: expected a CSS color as text, such as ` +
      '"#e67c7350"; in YAML, quote a hex color. Ignoring it.',
  );
}

/**
 * Reports every top-level week mark color that is not text.
 *
 * @param config - Merged configuration, as written
 * @param prefix - What its paths start with, `overlay.` for that block
 */
export function validateWeekMarkColors(config: Types.Config, prefix = ''): void {
  for (const key of WEEK_MARK_COLOR_OPTIONS) {
    validateWeekMarkColor(config[key], prefix + key);
  }
}

// Also read by the editor's upgrade path.
export const DEPRECATED_CONFIG_MAP: Readonly<Record<string, string>> = {
  max_events_to_show: 'compact_events_to_show',
  vertical_line_color: 'accent_color',
  horizontal_line_width: 'day_separator_width',
  horizontal_line_color: 'day_separator_color',
  row_spacing: 'day_spacing',
};

export const DEPRECATED_ENTITY_CONFIG_MAP: Readonly<Record<string, string>> = {
  max_events_to_show: 'compact_events_to_show',
};

/**
 * Options a configuration states whole: an event's tap and hold actions, and a day's tap. The
 * user's object replaces the default instead of merging into it, so one that names no `action`,
 * `{}` among them, is nothing on an event (`eventActionKind`), as the editor reads it, rather
 * than taking the default's `details`. A day's tap takes Home Assistant's actions too, whose
 * `data` an `overlay:` block must replace rather than add to. The card's own two actions still
 * merge: `_cardActionRuns` reads an object without `action` as one that runs.
 */
const WHOLE_OPTIONS: ReadonlySet<string> = new Set([
  'event_tap_action',
  'event_hold_action',
  'day_tap_action',
]);

/**
 * Merges a user configuration over the defaults, filling nested blocks key by key.
 *
 * A plain spread merges the top level only, so a `weather:` block naming just `entity:`
 * replaced the whole default sub-tree and arrived with `position`, `date` and `event` all
 * `undefined` — even though each is published with a default. That produced two defects in
 * v4 review, both fixed at the symptom: `resolveWeatherPosition` had to centralize a
 * `position` default the subscribe and render halves were resolving differently, and
 * `isCustomized` had to treat an absent value as not-customized so the editor's filter
 * stopped flagging keys the user never wrote. This is the cause behind both.
 *
 * Only plain objects recurse. **Arrays are replaced wholesale**, which is what `entities:`
 * needs — merging a two-calendar list over a three-calendar default would leave behind a
 * third calendar the user had deleted. A user value that is not a plain object always wins,
 * so `weather: null` clears the block rather than being merged into. So does any value of an
 * option in {@link WHOLE_OPTIONS}.
 *
 * The write path already matches this: `toStoredConfig` routes `weather` through
 * `stripWeatherDefaults`, which compares each nested option against these same defaults and
 * drops the ones that agree, so filling them in here does not make the editor write them
 * back into the user's YAML.
 *
 * @param defaults - Shipped defaults, treated as the shape to fill in from
 * @param overrides - Raw user configuration, which wins wherever it is present
 * @returns A new object; neither input is mutated
 */
export function mergeConfig(
  defaults: Record<string, unknown>,
  overrides: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...defaults };

  for (const [key, value] of Object.entries(overrides)) {
    const fallback = defaults[key];

    merged[key] =
      !WHOLE_OPTIONS.has(key) && Helpers.isConfigBlock(value) && Helpers.isConfigBlock(fallback)
        ? mergeConfig(fallback, value)
        : value;
  }

  return merged;
}

/**
 * The header toolbar with every member answered, which is how everything outside the
 * configuration layer reads it.
 */
export interface ResolvedToolbar {
  show: boolean;
  navigation: boolean;
  addEvent: boolean;
  /** Whether the layout switcher is on: drawn while it offers two layouts that fit. */
  viewSwitcher: boolean;
  /**
   * The layouts `view_switcher_layouts` names, in `DRAWN_VIEWS` order, each once: every layout by
   * default. The switcher offers these and the card's own `view` (`switcherOffers`).
   */
  switcherViews: ReadonlyArray<Types.EffectiveView>;
  /** Whether viewers get the mode button: with the view switcher under `auto` (`mode_button`). */
  modeButton: boolean;
  reset: boolean;
  refresh: boolean;
  search: boolean;
  /** Whether the button opening the card full size is drawn (`toolbar.overlay`). */
  overlay: boolean;
  /** How the calendar filter is offered, or false for none. */
  legend: false | Types.ToolbarLegendMode;
  /** How large the month's row draws the date navigation and the calendar chips. */
  size: Types.ToolbarSize;
  /** The buttons the configuration adds, in the order written; entries it cannot draw left out. */
  buttons: ReadonlyArray<Types.ToolbarButtonConfig>;
  /** The sidebar button, on a card with a to-do list. */
  todos: boolean;
}

/** Every value `toolbar.legend` accepts. */
export const TOOLBAR_LEGEND_VALUES: ReadonlyArray<false | Types.ToolbarLegendMode> = [
  false,
  'menu',
  'chips',
];

/** Every value `toolbar.size` accepts. */
export const TOOLBAR_SIZE_VALUES: ReadonlyArray<Types.ToolbarSize> = ['normal', 'large'];

/**
 * Reads the `toolbar:` block, member by member, falling back to the shipped default.
 *
 * Defensive rather than trusting `mergeConfig`: a user may write `toolbar: null`, which
 * replaces the default block, or a value of the wrong kind such as `show: "yes"`. Either reads
 * as the default for that member, so a typo never draws a control the user did not ask for and
 * never removes one they did. `legend: true` is one of those: the legend is a choice of mode,
 * and `true` names none, so it reads as the default, `menu`. A `size` other than `normal` or
 * `large` reads as `normal`. `buttons` is read entry by entry,
 * and an entry that cannot be drawn as written is left out (`isToolbarButton`).
 *
 * @param config - Configuration, merged or raw
 * @returns Every member of the toolbar, resolved
 */
export function resolveToolbar(config: Readonly<Pick<Types.Config, 'toolbar'>>): ResolvedToolbar {
  const defaults = DEFAULT_CONFIG.toolbar as Required<Types.ToolbarConfig>;
  const block: Readonly<Types.ToolbarConfig> = Helpers.isConfigBlock(config.toolbar)
    ? config.toolbar
    : {};
  const read = (
    key: Exclude<
      keyof Types.ToolbarConfig,
      'legend' | 'size' | 'buttons' | 'view_switcher_layouts' | 'mode_button'
    >,
  ): boolean =>
    typeof block[key] === 'boolean' ? (block[key] as boolean) : (defaults[key] as boolean);
  const switcherViews = resolveSwitcherViews(
    block.view_switcher_layouts,
    defaults.view_switcher_layouts,
  );
  const legend = TOOLBAR_LEGEND_VALUES.includes(block.legend as false | Types.ToolbarLegendMode)
    ? (block.legend as false | Types.ToolbarLegendMode)
    : defaults.legend;
  const size = TOOLBAR_SIZE_VALUES.includes(block.size as Types.ToolbarSize)
    ? (block.size as Types.ToolbarSize)
    : defaults.size;

  const viewSwitcher = read('view_switcher');

  return {
    show: read('show'),
    navigation: read('navigation'),
    addEvent: read('add_event'),
    viewSwitcher,
    switcherViews,
    modeButton: typeof block.mode_button === 'boolean' ? block.mode_button : viewSwitcher,
    reset: read('reset'),
    refresh: read('refresh'),
    search: read('search'),
    overlay: read('overlay'),
    legend,
    size,
    buttons: Array.isArray(block.buttons) ? block.buttons.filter(isToolbarButton) : [],
    // On unless written off; its default lives in `todos/config.ts` › TODO_DEFAULTS.
    todos: block.todos !== false,
  };
}

/**
 * The layouts a `view_switcher_layouts` value names, in `DRAWN_VIEWS` order: for a list, its members
 * that name a layout, each once, so an empty list names none. A value of any other kind reads as
 * the default.
 *
 * @param value - `view_switcher_layouts` as written
 * @param fallback - The shipped default, for a value of the wrong kind
 * @returns The layouts named
 */
function resolveSwitcherViews(
  value: unknown,
  fallback: ReadonlyArray<Types.EffectiveView>,
): ReadonlyArray<Types.EffectiveView> {
  const named: ReadonlyArray<unknown> = Array.isArray(value) ? value : fallback;
  return DRAWN_VIEWS.filter((view) => named.includes(view));
}

/**
 * The layouts the toolbar's view switcher offers: the card's own `view` and those
 * `view_switcher_layouts` names, in `DRAWN_VIEWS` order, while the toolbar is shown with its switcher
 * on and that comes to two or more. None otherwise, since a switcher of one layout is not drawn.
 * Whether each fits the card's width is the card's to decide.
 *
 * 🚨 The switcher counts only when the toolbar is shown. The shipped toolbar has
 * `view_switcher: true` and `show: false`, so reading the switcher flag alone would offer every
 * layout on nearly every card.
 *
 * @param config - Configuration, merged or raw
 * @returns The layouts offered, or none
 */
export function switcherOffers(
  config: Readonly<Pick<Types.Config, 'toolbar' | 'view'>>,
): ReadonlyArray<Types.EffectiveView> {
  const toolbar = resolveToolbar(config);
  if (!toolbar.show || !toolbar.viewSwitcher) return [];
  const offered = offeredViews(config, toolbar);
  return offered.length >= 2 ? offered : [];
}

/** The card's own `view` and the layouts its list names. */
function offeredViews(
  { view: own }: Readonly<Pick<Types.Config, 'view'>>,
  { switcherViews }: ResolvedToolbar,
): Types.EffectiveView[] {
  return DRAWN_VIEWS.filter((view) => view === own || switcherViews.includes(view));
}

/**
 * What the view switcher draws: the layouts `switcherOffers`' rule names, then To-dos last where
 * the card has lists and the To-dos view is reachable (spec §8.1–8.2), a single layout allowed
 * beside it. On a card without lists it is `switcherOffers`. Layouts alone go on deciding the
 * load and the cache key, so a switch to To-dos never refetches.
 *
 * @param config - Configuration, merged or raw
 * @param setup - The card's to-do setup
 * @returns The entries in the switcher's order, or none without a switcher
 */
export function switcherEntries(
  config: Readonly<Pick<Types.Config, 'toolbar' | 'view'>>,
  setup: TodoSetup = NO_TODOS,
): ReadonlyArray<Types.SwitcherEntry> {
  // A to-do-only card's body is the To-dos view alone: no layout to switch to (spec §8.5).
  if (setup.kind === 'todo-only') return [];
  if (setup.kind !== 'mixed' || !setup.reachable) return switcherOffers(config);
  const toolbar = resolveToolbar(config);
  if (!toolbar.show || !toolbar.viewSwitcher) return [];
  return [...offeredViews(config, toolbar), 'todos'];
}

/**
 * Whether the configuration asks for a toolbar that holds a control: `show` on, with any control
 * on, a switcher that offers two layouts, the mode button, or a button of its own. Search is not counted: the card
 * draws it only beside the date navigation, which it opens a match's day with, so it never makes
 * a toolbar of its own. The month's default height makes room for the toolbar where this holds
 * (`Sections.cardGridOptions`, `MonthRender.monthCardStyle`).
 *
 * Read from the configuration alone, so a Sections dashboard, which asks again only when the
 * configuration changes, gets the same answer as the card. What one device then draws can be
 * less: an add button needs a calendar it can write to, a switched layout has to fit, and a
 * filter needs a calendar to filter. The room is kept all the same, so the height does not move
 * with any of them.
 *
 * @param config - Configuration, merged or raw
 * @returns `true` while the configuration asks for a toolbar with a control in it
 */
export function asksForToolbar(config: Readonly<Types.Config>): boolean {
  const toolbar = resolveToolbar(config);
  if (!toolbar.show) return false;
  const todos = resolveTodoSetup(config, config);
  return (
    toolbar.navigation ||
    toolbar.addEvent ||
    toolbar.reset ||
    toolbar.refresh ||
    toolbar.overlay ||
    toolbar.modeButton ||
    (toolbar.todos && todos.kind === 'mixed') ||
    toolbar.legend !== false ||
    toolbar.buttons.length > 0 ||
    switcherEntries(config, todos).length > 0
  );
}

/**
 * The `toolbar.view_switcher_layouts` members the card leaves out, as written: each that names
 * no layout.
 *
 * @param config - Configuration, merged or raw
 * @returns The members left out, in the order written
 */
export function unknownSwitcherViews(config: Readonly<Pick<Types.Config, 'toolbar'>>): unknown[] {
  const list = Helpers.isConfigBlock(config.toolbar)
    ? config.toolbar.view_switcher_layouts
    : undefined;
  return Array.isArray(list)
    ? list.filter((member) => !DRAWN_VIEWS.includes(member as Types.EffectiveView))
    : [];
}

/**
 * Whether a `toolbar.buttons` entry can be drawn as written: an object naming an icon, whose
 * name and entity, where it has them, are text and whose `tap_action` is an action object. An
 * empty value, such as YAML's `name:` with nothing after it, counts as no value. Anything else
 * is left out whole rather than repaired, so a button is drawn exactly as configured or not at
 * all, never as an empty pill.
 *
 * @param entry - One entry as written
 * @returns True when the entry can be drawn
 */
function isToolbarButton(entry: unknown): entry is Types.ToolbarButtonConfig {
  if (!Helpers.isConfigBlock(entry)) return false;
  const { icon, name, entity, tap_action: action } = entry;
  const absent = (value: unknown): boolean => value === undefined || value === null;
  return (
    typeof icon === 'string' &&
    icon.trim() !== '' &&
    (absent(name) || typeof name === 'string') &&
    (absent(entity) || typeof entity === 'string') &&
    (absent(action) || Helpers.isConfigBlock(action))
  );
}

/**
 * The `toolbar.buttons` entries the card leaves out, as written: each one it cannot draw
 * (`isToolbarButton`).
 *
 * @param config - Configuration, merged or raw
 * @returns The entries left out, in the order written
 */
export function undrawableToolbarButtons(
  config: Readonly<Pick<Types.Config, 'toolbar'>>,
): unknown[] {
  const list = Helpers.isConfigBlock(config.toolbar) ? config.toolbar.buttons : undefined;
  return Array.isArray(list) ? list.filter((entry) => !isToolbarButton(entry)) : [];
}

/**
 * Reports removed config keys found in the raw user configuration.
 *
 * Reads the raw config before `DEFAULT_CONFIG` fills every key in. Entity entries are
 * inspected before `normalizeEntities` turns them into the canonical shape.
 *
 * @param config - Raw configuration passed to `setConfig`
 * @returns Human-readable messages, one per removed key found; empty when the config is clean
 */
export function findDeprecatedKeys(config: Partial<Types.Config>): string[] {
  const raw = config as Record<string, unknown>;
  const messages: string[] = [];

  for (const [oldKey, newKey] of Object.entries(DEPRECATED_CONFIG_MAP)) {
    if (oldKey in raw) {
      messages.push(`"${oldKey}" was removed in v3.0.0 and is being ignored — use "${newKey}"`);
    }
  }

  const entities = raw.entities;
  if (Array.isArray(entities)) {
    entities.forEach((entity, index) => {
      if (typeof entity !== 'object' || entity === null) return;
      const entry = entity as Record<string, unknown>;

      for (const [oldKey, newKey] of Object.entries(DEPRECATED_ENTITY_CONFIG_MAP)) {
        if (oldKey in entry) {
          messages.push(
            `"${oldKey}" on entities[${index}] was removed in v3.0.0 and is being ignored — use "${newKey}"`,
          );
        }
      }
    });
  }

  return messages;
}

/**
 * Sanitizes every numeric option so invalid values fall back to their defaults.
 *
 * @param config - Configuration to normalize (mutated in place)
 * @returns The same configuration instance, for chaining
 */
export function normalizeNumericOptions(config: Types.Config): Types.Config {
  // Required values fall back to their defaults; a missing or invalid value must never
  // reduce the visible range to zero.
  config.days_to_show = toValidNumber(config.days_to_show, 1) ?? DEFAULT_CONFIG.days_to_show;
  config.refresh_interval =
    toValidNumber(config.refresh_interval, 1) ?? DEFAULT_CONFIG.refresh_interval;
  config.event_background_opacity =
    toValidNumber(config.event_background_opacity, 0) ?? DEFAULT_CONFIG.event_background_opacity;
  validatePastEventOpacity(config.past_event_opacity);
  config.past_event_opacity =
    toValidPercentage(config.past_event_opacity) ?? DEFAULT_CONFIG.past_event_opacity;
  // Any number above 0, as a calendar's `text_scale`; anything else draws at the card's size.
  config.today_date_scale = toValidNumber(config.today_date_scale, Number.MIN_VALUE) ?? 1;
  config.past_date_scale = toValidNumber(config.past_date_scale, Number.MIN_VALUE) ?? 1;
  config.past_date_opacity = toValidPercentage(config.past_date_opacity) ?? 100;
  // Any number of pixels above 0; anything else is the shipped width, so a lane always has room.
  config.min_lane_width =
    toValidNumber(config.min_lane_width, Number.MIN_VALUE) ?? DEFAULT_CONFIG.min_lane_width;
  config.minute_step = toMinuteStep(config.minute_step, DEFAULT_CONFIG.minute_step);
  if (toFontWeightCss(config.today_date_font_weight) === undefined) {
    config.today_date_font_weight = 'default';
  }
  if (toFontWeightCss(config.past_date_font_weight) === undefined) {
    config.past_date_font_weight = 'default';
  }

  // Optional limits: `undefined` means "no limit", so invalid values clear them rather
  // than collapsing to zero and hiding content.
  config.compact_days_to_show = toValidNumber(config.compact_days_to_show, 1);
  config.compact_events_to_show = toValidNumber(config.compact_events_to_show, 0);
  config.countdown_max_days = toValidNumber(config.countdown_max_days, 0);
  config.skip_first_events = toValidNumber(config.skip_first_events, 0);

  return config;
}

/**
 * Coerces a bare number written against a length-valued option into pixels.
 *
 * Two paths produce one. Home Assistant's YAML parser types `day_spacing: 4` as a number,
 * and the visual editor renders these options as free-text fields, so typing `10` into one
 * hands back the string `'10'`. Neither is a valid CSS length: it reaches `styleMap` or a
 * custom property unitless, the browser rejects the declaration, and the rule silently
 * disappears. Nothing errors and nothing is logged — the option simply has no effect,
 * which reads as the option being broken.
 *
 * A rejected declaration is not merely a missing gap, because the browser discards the
 * whole declaration rather than the offending part: `additional_card_spacing: 8` takes the
 * card's `padding: calc(var(--…) + 16px) 16px` down to `0`, losing the base padding too.
 *
 * Length-ness is inferred from the shipped default, falling back to {@link
 * LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT} for the options whose default cannot express it.
 * Values that carry no bare number, and genuinely numeric options, pass through untouched
 * — except a missing one. A blank YAML value parses as `null`, which means "no value
 * supplied" rather than a value to preserve, so a length-valued option falls back to what
 * it ships with. The options in {@link FOLDED_OPTIONS} are stricter still: any value that is
 * not a size they can be drawn at falls back the same way.
 *
 * @param key - Option the value was written against: its name, or its dotted path inside a
 *   nested group, such as `weather.date.icon_size`
 * @param value - Raw configured value, which YAML or the editor may have typed as a number
 * @returns The value, with a bare number turned into a pixel length and a missing one
 *   replaced by the shipped default, where appropriate
 */
export function coercePixelLength(key: string, value: unknown): unknown {
  return coercePixelLengthAgainst(valueAtPath(DEFAULT_CONFIG, key), value, key);
}

/**
 * Reads an option by its path: its name at the top level, or a dotted path such as
 * `weather.date.icon_size` inside a nested group.
 *
 * @param source - Configuration to read, or `DEFAULT_CONFIG` for the shipped default
 * @param path - Option path
 * @returns The value, or `undefined` when any step is missing or not an object
 */
function valueAtPath(source: unknown, path: string): unknown {
  let value = source;

  for (const step of path.split('.')) {
    value = isPlainObject(value) ? value[step] : undefined;
  }

  return value;
}

/**
 * {@link coercePixelLength} against a shipped default supplied directly.
 *
 * Split out so the nested walk can pass the default it has already descended to, and
 * exported so the column-only options can reuse the *same* inference. Those keys are
 * absent from `DEFAULT_CONFIG` — they live in `COLUMN_DEFAULTS` — so {@link
 * coercePixelLength} looks them up as `undefined` and returns every value untouched.
 * Reusing this rather than repeating the test is what stops the two tables of lengths
 * from drifting apart.
 *
 * @param shippedDefault - The value this option ships with, at the same nesting level
 * @param value - Raw configured value, which YAML or the editor may have typed as a number
 * @param key - Option path, where one applies: the name at the top level, or the dotted path
 *   of a nested option. Only consulted for the options in
 *   {@link LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT}, whose default cannot mark them itself, and
 *   in {@link FOLDED_OPTIONS}, which fold what they cannot use.
 * @returns The value, with a bare number turned into a pixel length and a missing one
 *   replaced by the shipped default, where appropriate
 */
export function coercePixelLengthAgainst(
  shippedDefault: unknown,
  value: unknown,
  key?: string,
): unknown {
  const lengthValued = isLengthValued(shippedDefault, key);

  // A blank YAML value — `day_separator_width:` with nothing after the colon — parses as
  // `null`, and a key written explicitly as `undefined` survives `setConfig`'s merge the
  // same way. Both mean "no value supplied", so a length-valued option has to
  // fall back to what it ships with. This mirrors the contract `toValidNumber` already
  // states for numeric options: empty editor values and `null` must not collapse an
  // option. Without it the `null` reaches `isZeroLength`, which calls `.trim()` on it and
  // throws a `TypeError` that takes the whole card down to a blank box.
  //
  // Deliberately narrow. An empty string, `NaN` and `Infinity` also reach here and are
  // pinned as pass-through by `tests/pixel-length-coercion.test.ts`: none of them throws,
  // and substituting a default for them would replace a dead rule with a guess. The one
  // exception is the table checked next, where an unusable value is not a dead rule.
  if (value === null || value === undefined) {
    return lengthValued ? shippedDefault : value;
  }

  // For these options an unusable value releases the element's own size instead of
  // dropping one rule, so anything that is not a size they can be drawn at is folded.
  const validate = key === undefined ? undefined : foldValidator(key);
  if (validate !== undefined) {
    return validate(value) ?? foldedTo(key!, shippedDefault);
  }

  const bare = bareNumber(value);
  if (bare === undefined) {
    return value;
  }

  return lengthValued ? `${bare}px` : value;
}

/**
 * What an unusable value stands for: the shipped default, but for `card_height`, which has none. A
 * line that names no height is `auto`, as tall as what the card shows, since only a missing one asks
 * for the height the card has by itself (`utils/default-height.ts`).
 */
const foldedTo = (key: string, shippedDefault: unknown): unknown =>
  key === 'card_height' ? 'auto' : shippedDefault;

/**
 * Length options whose unusable value takes the layout down with it, so it is folded to
 * the shipped default rather than passed through.
 *
 * For most lengths a value the browser cannot use costs only its own rule: the declaration
 * is dropped and a gap or a font size quietly reverts. These are different, because they
 * size icons, and an icon has a size of its own. Each reaches Home Assistant's
 * `ha-svg-icon` as `--mdc-icon-size`, which it reads as `width: var(--mdc-icon-size,
 * 24px)`. That fallback covers a missing property, not one holding something `width`
 * cannot use — so `6 px` leaves the icon's box `auto` and its SVG takes the browser's
 * default 300px width (#620). `today_indicator_size` took over today's column header that
 * way and filled the date column in list view, and an image indicator went to its natural
 * size. The clock, location, description and weather icons blew up the same way, to 300px
 * across in list and column view, except that a day header's weather icon stopped at the
 * width of its column. In grid view the time fit dropped the clock icon rather than draw
 * it that wide.
 *
 * Measured in Chromium, the same failure follows from a negative size, a percentage, a
 * keyword such as `large`, a decimal comma and a unit typo — not only from the space. So
 * the fold is decided by {@link toValidSize}, which accepts what an icon can be drawn at,
 * rather than by a list of known mistakes.
 *
 * Entries are option paths: the name of a top-level option, and the dotted path of a
 * nested one, because `icon_size` on its own names an option in both `weather.date` and
 * `weather.event`. Consulted wherever {@link coercePixelLengthAgainst} is handed a path:
 * every level of the `setConfig` walk, every view override, and the editor's comparisons,
 * so all three agree on the folded value.
 */
export const LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE: ReadonlySet<string> = new Set([
  'today_indicator_size',
  'time_icon_size',
  'location_icon_size',
  'description_icon_size',
  'weather.date.icon_size',
  'weather.event.icon_size',
]);

/**
 * Font-size options whose unusable value is folded to the shipped default rather than passed
 * through, judged as a font size by {@link toValidFontSize}.
 *
 * On its own a font size the browser cannot use is harmless: the declaration is dropped and
 * the text inherits. The damage came from the places that also read these as lengths. The
 * date column is 1.75 times `day_font_size` wide, so `26 px` or a misspelled unit made the
 * width invalid and the column took half the card, squeezing the events beside it.
 * `event_font_size` sized calendar label icons through `--mdc-icon-size` and label images
 * through `height`, so the same mistakes drew a label icon 300px across and an image at its
 * natural size. Every one of those places now takes any valid font size (see
 * `scaleFontSize` and the stylesheet), so what is left to refuse is a value that is not a
 * font size at all.
 *
 * Kept apart from {@link LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE}, because the two accept
 * different things: a keyword such as `large` and a percentage are good font sizes and bad
 * icon sizes. That table is also reconciled against every `--mdc-icon-size` in the
 * stylesheet, which no font size feeds.
 *
 * Entries are option paths, as in the icon-size table, so the two weather `font_size`
 * options are named by where they live. The last two live in the `month:` block only and are
 * named bare, as its other options are; the top-level check skips them and the block's reports
 * them, with the block's default.
 */
export const FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE: ReadonlySet<string> = new Set([
  'title_font_size',
  'now_next_font_size',
  'week_number_font_size',
  'month_separator_label_font_size',
  'weekday_font_size',
  'day_font_size',
  'month_font_size',
  'event_font_size',
  'time_font_size',
  'location_font_size',
  'description_font_size',
  'weather.date.font_size',
  'weather.event.font_size',
  'cell_event_font_size',
  'cell_time_font_size',
]);

/**
 * The accent bar's width, folded to its shipped default when it is not a width the bar can
 * be drawn at.
 *
 * Until the bar became an element of its own, an unusable width cost only the bar: it was a
 * border, the browser dropped the declaration, and the stripe disappeared while the text
 * kept its place. The width now also decides where an event's text starts, inside a
 * `calc()` in list, column and grid view alike, and a browser discards the whole
 * declaration when one of its terms is unusable. So `2 px`, a misspelled unit or a word took
 * the text's start padding to 0 and ran the text under the bar. Measured in Chromium.
 *
 * Judged by {@link toValidBarWidth}: a size by {@link toValidSize}'s rule, which is already
 * the rule for a border width, plus the keywords a border width takes.
 *
 * Entries are option paths, as in the icon-size table. Its own table rather than an entry in
 * {@link LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE}, which is reconciled against every
 * `--mdc-icon-size` in the stylesheet, and the bar width feeds none.
 */
export const BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE: ReadonlySet<string> = new Set([
  'vertical_line_width',
]);

/**
 * The whole card's heights, whose unusable value is folded rather than passed through: its height
 * and its cap, and Month's pair for its narrow form, judged by {@link toValidCardHeight} and
 * {@link toValidCardMaxHeight}.
 *
 * A month measures how many lines fit under a date from a week's height, so a week must never
 * be sized by its events, and the other layouts fill what the card's height leaves them. A
 * percentage resolves against a height the card does not have, and a keyword such as
 * `fit-content` sizes the box by what is in it. A card height takes `auto`, the layout's own
 * height, and a cap takes `none`; anything else that is not a length folds the same way.
 *
 * `card_height` and `card_max_height` fold to `auto` and `none`, at the top level and in every
 * layout's block. A narrow or compact key has no default of its own: unusable, it counts as unset
 * and its form takes the card's value. Its own table, for the reason the bar width has one.
 */
export const CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE: ReadonlySet<string> = new Set([
  'card_height',
  'card_max_height',
  'narrow_card_height',
  'narrow_card_max_height',
  'compact_card_height',
  'compact_card_max_height',
]);

/**
 * The keywords a border width takes, at the widths CSS defines for them, and `none`.
 *
 * `thin`, `medium` and `thick` drew the old border at 1px, 3px and 5px, and still draw the
 * bar so, but a keyword cannot be added to a length, so the text's start could not use one.
 * They are rewritten as the widths they stand for. `none` is no border width at all, but the
 * old border dropped it and so drew no stripe, which is what writing it means: it becomes
 * `0px`, the documented way to hide the bar, rather than the default 2px.
 */
const BAR_WIDTH_KEYWORDS: Readonly<Record<string, string>> = {
  thin: '1px',
  medium: '3px',
  thick: '5px',
  none: '0px',
};

/**
 * Every option that folds an unusable value: the icon sizes, the font sizes, the bar width, a
 * month's heights.
 */
export const FOLDED_OPTIONS: ReadonlyArray<string> = [
  ...LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE,
];

/**
 * The rule that decides whether an option's value folds, or `undefined` for an option that
 * never folds.
 *
 * @param key - Option path
 * @returns {@link toValidSize}, {@link toValidFontSize}, {@link toValidBarWidth},
 *   {@link toValidCardHeight}, {@link toValidCardMaxHeight}, or `undefined`
 */
function foldValidator(key: string): ((value: unknown) => string | undefined) | undefined {
  if (LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return toValidSize;
  }

  if (BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return toValidBarWidth;
  }

  if (CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return key.endsWith('_max_height') ? toValidCardMaxHeight : toValidCardHeight;
  }

  return FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key) ? toValidFontSize : undefined;
}

/**
 * Every CSS length unit: absolute, font-relative, viewport and container. `%` is not one —
 * see {@link toValidSize}.
 */
const LENGTH_UNIT =
  '(?:px|cm|mm|q|in|pt|pc|r?em|r?ex|r?cap|r?ch|r?ic|r?lh|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))';

/**
 * A size as CSS writes it — a non-negative number, in any notation CSS reads, and a unit:
 * `6px`, `.75rem`, `1REM`, `1e1px`.
 */
const SIZE = new RegExp(`^\\+?(?:\\d*\\.)?\\d+(?:e[+-]?\\d+)?${LENGTH_UNIT}$`, 'i');

/**
 * A number, whitespace, then a length unit, anywhere in a value — `6 px`, which is what
 * #620 typed. CSS reads that as a number followed by a word, which is never valid, so
 * closing it up cannot change the meaning of a value that already worked. Global, and so
 * only ever handed to `replace`, which resets `lastIndex` itself; a `test` or `exec` on it
 * would carry position from one call into the next.
 */
const SPACE_BEFORE_UNIT = new RegExp(`(\\d)\\s+(${LENGTH_UNIT})(?![a-z])`, 'gi');

/**
 * {@link SPACE_BEFORE_UNIT} for a font size, which can also be a percentage: `150 %` is as
 * unreadable to CSS as `6 px`, and can only have meant `150%`.
 */
const SPACE_BEFORE_FONT_SIZE_UNIT = new RegExp(`(\\d)\\s+(${LENGTH_UNIT}|%)(?![a-z])`, 'gi');

/** A percentage as CSS writes it, which for a font size is a share of the parent's. */
const PERCENTAGE = /^\+?(?:\d*\.)?\d+(?:e[+-]?\d+)?%$/i;

/**
 * The keywords `font-size` takes beyond its lengths and percentages: the absolute sizes, the
 * two relative steps, `math`, and the CSS-wide keywords — see {@link toValidFontSize} for
 * what the last group does here.
 */
const FONT_SIZE_KEYWORD =
  /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|larger|smaller|math|inherit|initial|unset|revert|revert-layer)$/i;

/**
 * A value shaped like a CSS function — `calc()`, `min()`, `round()`, `var()` and the rest —
 * including one YAML spread over several lines.
 */
const SIZE_FUNCTION = /^[a-z][a-z-]*\([\s\S]*\)$/i;

/**
 * Semicolons and whitespace at the end of a value — where a CSS declaration ends, and
 * nothing a size contains.
 */
const DECLARATION_END = /[\s;]+$/;

/** An `!important` flag at the end of a value, in any case and spacing CSS accepts. */
const IMPORTANT_FLAG = /!\s*important$/i;

/**
 * Whether the browser accepts a value written as a function for a property.
 *
 * An icon size asks about `border-top-width`, because that property takes exactly what an
 * icon can be drawn at — a non-negative length, with no percentage and no `auto` — so its
 * answer refuses `calc(6pz)` and `calc(50%)` and accepts `round(up, 0.5em, 1px)`. A font size
 * asks about `font-size` itself. Neither property's own keywords reach this, because only a
 * value shaped like a function is asked. A `var()` always passes: the property it names is
 * not known until layout.
 *
 * Where nothing can answer — the Node scripts that import this module — the value is kept.
 * The test suite's happy-dom does answer, and answers `true` to everything, so a test of
 * the refusing branch has to supply the browser's answer itself.
 *
 * @param property - The CSS property the value has to work in
 * @param value - A function-shaped value, already tidied
 * @returns `true` unless a browser says it cannot use the value
 */
function browserAccepts(property: string, value: string): boolean {
  return (
    typeof CSS === 'undefined' ||
    typeof CSS.supports !== 'function' ||
    CSS.supports(property, value)
  );
}

/**
 * A size an icon or an image can be drawn at, tidied, or `undefined` when there is none.
 *
 * Accepts a non-negative CSS length — a number and a length unit — and forgives the
 * spellings that can only have meant one: a bare number, which gains `px` as it does for
 * every length option; whitespace between a number and its unit, which is closed up, so
 * `6 px` becomes `6px`, inside a `calc()` as well; and a trailing semicolon, which no size
 * can contain and which the card already tolerated by accident, because the first render
 * writes the style attribute as text.
 *
 * An `!important` flag after the size is kept, written ` !important`, the one spelling
 * Lit's `styleMap` reads as the declaration's priority rather than as part of its value.
 * The card already honored it that way, so `20px !important` drew at 20px and outranked an
 * `!important` declaration of the same property from card-mod or a theme. Folding it, or
 * keeping the size and dropping the flag, would each have changed what such a card drew.
 *
 * Everything else is refused, and each kind was measured breaking an icon in Chromium. A
 * percentage resolves against a different box in every rule that reads it: the today
 * indicator's dot drew 150px wide for `50%`, the weekday's offset grew past 300px for
 * `150%`, and even inside `min(20px, 50%)`, where the clock icon itself drew at 20px, the
 * box around it went 300px wide. A negative size, a keyword such as `large` or `auto`, and
 * a unit CSS does not have — which is how a typo arrives — each released the icon's own
 * size.
 *
 * A function is checked by the browser, through {@link browserAccepts}, once its spaces are
 * closed up — and refused outright if it holds a percentage, so that answer does not depend
 * on which browser is asking. The one value nothing here can check is a `var()` or `env()`
 * naming a property that holds no length.
 *
 * @param value - Raw configured value
 * @returns The size to use, with its `!important` flag if it carried one, or `undefined`
 *   when the value cannot be one
 */
export function toValidSize(value: unknown): string | undefined {
  return withDeclarationSyntax(value, sizeOf);
}

/**
 * A font size, tidied, or `undefined` when the value is not one.
 *
 * Judged as a font size rather than by {@link toValidSize}'s rule for icons, because
 * `font-size` takes more: a percentage of the parent's size such as `150%`, the absolute
 * keywords from `xx-small` to `xxx-large`, the relative steps `larger` and `smaller`, and
 * `math`, beside every length an icon takes. The same spellings are forgiven — a bare
 * number gains `px`, a space before the unit is closed up (`26 px`, `150 %`), a trailing
 * semicolon is dropped, and an `!important` flag is kept as {@link toValidSize} keeps it.
 *
 * A function is asked about `font-size` itself, through {@link browserAccepts}, so
 * `clamp(12px, 150%, 30px)` is kept where an icon size would refuse the percentage.
 *
 * Refused, and so folded: a negative size, a unit CSS does not have, and a word that is no
 * font size (`big`, `auto`).
 *
 * The CSS-wide keywords `inherit`, `initial`, `unset`, `revert` and `revert-layer` are kept,
 * unlike an icon size's. Each is a font size, and folding one would change what a card using
 * it draws: `inherit` follows the text around it, and the default would replace that with a
 * fixed size. The weekday, day and month carry their option as an inline style, so there the
 * keyword means what it says. Elsewhere it reaches a custom property, where it applies to the
 * property rather than to the font, so the rule reading it takes its own fallback or, having
 * none, inherits. The one place that derives a length from a font size, the date column,
 * takes them as the inherited size and `initial` as `medium` (see `scaleFontSize`).
 *
 * @param value - Raw configured value
 * @returns The font size to use, with its `!important` flag if it carried one, or
 *   `undefined` when the value cannot be one
 */
export function toValidFontSize(value: unknown): string | undefined {
  return withDeclarationSyntax(value, fontSizeOf);
}

/**
 * The accent bar's width, tidied, or `undefined` when the value cannot be one.
 *
 * A border width keyword becomes the width it stands for (see {@link BAR_WIDTH_KEYWORDS});
 * anything else is judged as {@link toValidSize} judges an icon size, whose rule is the
 * border-width rule already: a non-negative length, no percentage.
 *
 * @param value - Raw configured value
 * @returns The width to use, or `undefined` when the value cannot be one
 */
export function toValidBarWidth(value: unknown): string | undefined {
  const keyword =
    typeof value === 'string' ? BAR_WIDTH_KEYWORDS[value.trim().toLowerCase()] : undefined;

  return keyword ?? toValidSize(value);
}

/**
 * A row's height, tidied, or `undefined` when the value cannot be one: a size by
 * {@link toValidSize}'s rule, a non-negative length with no percentage and no keyword, which is a
 * length a row can be drawn at whatever is in it. An `!important` flag is dropped rather than
 * kept, since the card writes the height into a custom property and a `calc()` of its own, where
 * the flag means nothing and would make the `calc()` unusable.
 *
 * @param value - Raw configured value
 * @returns The height to use, or `undefined` when the value cannot be one
 */
export function toValidRowHeight(value: unknown): string | undefined {
  return toValidSize(value)?.replace(/ !important$/, '');
}

/**
 * Whether a value is a keyword, in any case, around whitespace and a CSS declaration's trailing
 * semicolons.
 *
 * @param value - Raw configured value
 * @param keyword - The keyword, in lowercase
 * @returns `true` when the value is that keyword
 */
function isKeyword(value: unknown, keyword: string): boolean {
  return (
    typeof value === 'string' && value.replace(DECLARATION_END, '').trim().toLowerCase() === keyword
  );
}

/**
 * A whole card's height, tidied, or `undefined` when the value cannot be one: `auto`, the
 * layout's own height, or a length a row can be drawn at by {@link toValidRowHeight}'s rule, a
 * `calc()`, a `var()` and a viewport unit such as `dvh` included. A percentage and every other
 * keyword are refused, since each would size the card by its events or by a height it does not
 * have.
 *
 * @param value - Raw configured value
 * @returns `auto`, the height to use, or `undefined` when the value cannot be one
 */
export function toValidCardHeight(value: unknown): string | undefined {
  return isKeyword(value, 'auto') ? 'auto' : toValidRowHeight(value);
}

/**
 * A whole card's cap, tidied, or `undefined` when the value cannot be one: `none`, no cap, or a
 * length by {@link toValidCardHeight}'s rule.
 *
 * @param value - Raw configured value
 * @returns `none`, the cap to use, or `undefined` when the value cannot be one
 */
export function toValidCardMaxHeight(value: unknown): string | undefined {
  return isKeyword(value, 'none') ? 'none' : toValidRowHeight(value);
}

/**
 * Removes what a CSS declaration adds around a value — trailing semicolons and an
 * `!important` flag — judges the value that remains, and puts the flag back.
 *
 * @param value - Raw configured value
 * @param judge - Tidies the bare value, or returns `undefined` when it is unusable
 * @returns The tidied value, written ` !important` when it carried the flag, or `undefined`
 */
function withDeclarationSyntax(
  value: unknown,
  judge: (written: unknown) => string | undefined,
): string | undefined {
  if (typeof value !== 'string') {
    return judge(value);
  }

  const written = value.replace(DECLARATION_END, '').trim();
  if (!IMPORTANT_FLAG.test(written)) {
    return judge(written);
  }

  const size = judge(written.replace(IMPORTANT_FLAG, '').replace(DECLARATION_END, '').trim());
  return size === undefined ? undefined : `${size} !important`;
}

/**
 * The size half of {@link toValidSize}, for a value with its declaration syntax removed.
 *
 * @param written - The value, trimmed, or a value YAML typed as something other than text
 * @returns The size, tidied, or `undefined` when the value cannot be one
 */
function sizeOf(written: unknown): string | undefined {
  const bare = bareNumber(written);
  const text =
    bare !== undefined
      ? `${bare}px`
      : typeof written === 'string'
        ? written.replace(SPACE_BEFORE_UNIT, '$1$2')
        : '';

  if (SIZE.test(text)) {
    return text;
  }

  return SIZE_FUNCTION.test(text) && !text.includes('%') && browserAccepts('border-top-width', text)
    ? text
    : undefined;
}

/**
 * The font-size half of {@link toValidFontSize}, for a value with its declaration syntax
 * removed.
 *
 * @param written - The value, trimmed, or a value YAML typed as something other than text
 * @returns The font size, tidied, or `undefined` when the value cannot be one
 */
function fontSizeOf(written: unknown): string | undefined {
  const bare = bareNumber(written);
  const text =
    bare !== undefined
      ? `${bare}px`
      : typeof written === 'string'
        ? written.replace(SPACE_BEFORE_FONT_SIZE_UNIT, '$1$2')
        : '';

  if (SIZE.test(text) || PERCENTAGE.test(text) || FONT_SIZE_KEYWORD.test(text)) {
    return text;
  }

  return SIZE_FUNCTION.test(text) && browserAccepts('font-size', text) ? text : undefined;
}

/**
 * Whether a value written for an option would be folded to its shipped default.
 *
 * Only an option in {@link FOLDED_OPTIONS} folds, and only a value that is present and not
 * blank: a missing or blank one means "not set", which takes the default without being a
 * mistake.
 *
 * @param key - Option path the value was written against: the name of a top-level option,
 *   or the dotted path of a nested one
 * @param value - Raw value, before normalization
 * @returns `true` when the value cannot be used and the default will stand in for it
 */
export function foldsToDefault(key: string, value: unknown): boolean {
  const validate = foldValidator(key);

  return (
    validate !== undefined &&
    value !== undefined &&
    value !== null &&
    !(typeof value === 'string' && value.trim() === '') &&
    validate(value) === undefined
  );
}

/**
 * Reports a folded length or font size at the configuration boundary.
 *
 * Called from `setConfig`, through {@link validateFoldedLengths}, and from the
 * view-override validation rather than from {@link coercePixelLengthAgainst}, which the
 * editor runs on every keystroke.
 *
 * @param key - Option path in {@link FOLDED_OPTIONS}
 * @param value - Raw value, before normalization
 * @param path - Where the value was written, as the diagnostic names it — the option path
 *   itself, or `column.time_icon_size` for a view override
 * @param fallback - What the value folds to: the shipped top-level default, or a view block's
 *   own for an option that lives in one alone
 */
export function validateFoldedLength(
  key: string,
  value: unknown,
  path: string = key,
  fallback: unknown = foldedTo(key, valueAtPath(DEFAULT_CONFIG, key)),
): void {
  if (!foldsToDefault(key, value)) {
    return;
  }

  const expected = FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)
    ? 'a CSS font size such as "14px", "1.2em", "120%" or "large"'
    : BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)
      ? 'a non-negative CSS length such as "2px" or "0.2em", or "thin", "medium" or "thick"'
      : CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)
        ? key.endsWith('_max_height')
          ? '"none" or a non-negative CSS length such as "40rem", "600px" or "90dvh", not a ' +
            'percentage or another keyword'
          : '"auto" or a non-negative CSS length such as "44rem", "600px" or "100dvh", not a ' +
            'percentage or another keyword'
        : 'a non-negative CSS length such as "6px" or "0.5em"';
  // `title_font_size` ships unset, so folding it means leaving the title at the size it
  // would have had without the option.
  const outcome =
    fallback === undefined ? 'Ignoring it.' : `Falling back to "${String(fallback)}".`;

  Logger.warn(`Invalid ${path} ${JSON.stringify(value)}: expected ${expected}. ${outcome}`);
}

/**
 * Reports every folded length and font size in a merged configuration, on the values as
 * written.
 *
 * Reads each option by its path, so a nested one such as `weather.date.icon_size` is
 * checked where it lives rather than looked for at the top level, where it never is.
 *
 * @param config - Merged configuration, before {@link normalizeLengthOptions} replaces the
 *   values it folds
 * @param prefix - What its paths start with, `overlay.` for that block
 */
export function validateFoldedLengths(config: Types.Config, prefix = ''): void {
  for (const key of FOLDED_OPTIONS) {
    // A view block's own option, which the top level does not hold.
    if (!Helpers.hasOwn(DEFAULT_CONFIG, key.split('.')[0])) continue;
    validateFoldedLength(key, valueAtPath(config, key), prefix + key);
  }
}

/**
 * Length-valued options whose shipped default cannot mark them as such.
 *
 * Inferring length-ness from the default is right for almost every option and is what
 * keeps this from being a list somebody has to remember to update — but it can only work
 * when the default *is* a pixel length. These seven ship something else, so the inference
 * reads them as ordinary strings and returns every value untouched:
 *
 * | Option                | Ships          | Why it is not a pixel length          |
 * | --------------------- | -------------- | ------------------------------------- |
 * | `title_font_size`     | `undefined`    | unset means "inherit the HA card size" |
 * | `now_next_font_size`  | `undefined`    | unset means 1.5 times the event font size |
 * | `progress_bar_width`  | `undefined`    | unset means "per placement" — 60px in list view, 80% in column |
 * | `progress_bar_height` | `'0.75em'`     | follows the time font size            |
 * | `height`              | `'auto'`       | a CSS keyword                         |
 * | `max_height`          | `'none'`       | a CSS keyword                         |
 * | `axis_width`          | `'max-content'` | scales with the axis label text       |
 *
 * All seven reach CSS where a length is expected, so a bare number breaks them exactly as
 * it breaks `day_spacing`: `font-size: var(--calendar-card-font-size-title, …)` given a
 * unitless `24` **substitutes** rather than falling back, so the declaration goes invalid
 * at computed-value time and the title silently drops to its inherited size — worse than
 * never setting the option. Five of the seven are free-text fields in the visual editor,
 * where typing `24` is the natural thing to do.
 *
 * `today_indicator_position` is deliberately absent. It ships `'15% 50%'`, which is a
 * background-position *pair* rather than a length, so a bare number there is genuinely
 * ambiguous — `20` could mean `20%` or `20px`, and it is parsed by
 * `parseIndicatorPosition` rather than handed to CSS. Appending a unit would be a guess.
 *
 * Holds top-level names only. A nested option reaches the check under its whole dotted path,
 * such as `weather.date.font_size`, so a nested key that happens to share one of these names
 * cannot pick up the exception by accident.
 */
export const LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT: ReadonlySet<string> = new Set([
  'title_font_size',
  'now_next_font_size',
  // Unset by default, so a layout drawing lanes can tell a rule nobody set from one set to 0.
  'day_separator_width',
  'progress_bar_width',
  'progress_bar_height',
  'height',
  'max_height',
  'axis_width',
  'column_width',
]);

/**
 * Whether an option takes a CSS length.
 *
 * The single place the inference lives, so the bare-number coercion and the missing-value
 * fallback above read the same answer and cannot drift apart.
 *
 * @param shippedDefault - The value an option ships with
 * @param key - Top-level option name, where one applies
 * @returns `true` when the option takes a CSS length
 */
function isLengthValued(shippedDefault: unknown, key?: string): boolean {
  return (
    isPixelLengthDefault(shippedDefault) ||
    (key !== undefined && LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT.has(key))
  );
}

/**
 * Whether a shipped default marks its option as length-valued.
 *
 * The primary half of the inference, covering every option that ships a pixel length —
 * which is nearly all of them. {@link isLengthValued} pairs it with the named exceptions.
 *
 * @param shippedDefault - The value an option ships with
 * @returns `true` when the default is a plain pixel length
 */
function isPixelLengthDefault(shippedDefault: unknown): boolean {
  return typeof shippedDefault === 'string' && /^-?\d+(?:\.\d+)?px$/.test(shippedDefault);
}

/**
 * The numeric text of a value that carries a number and no unit, in either form config
 * arrives in: a YAML-typed number, or the string a visual-editor text field hands back.
 *
 * There is no valid unitless CSS length, so a value matching this is already broken
 * wherever a length is expected — which is what makes appending `px` safe rather than a
 * guess. Surrounding whitespace is tolerated for the same reason: `' 10 '` cannot mean
 * anything else either.
 *
 * @param value - Raw configured value
 * @returns Its numeric text, or `undefined` when it carries no bare number
 */
function bareNumber(value: unknown): string | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? `${value}` : undefined;
  }
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return /^-?\d+(?:\.\d+)?$/.test(trimmed) ? trimmed : undefined;
}

/**
 * Applies {@link coercePixelLength} across every option, including nested groups.
 *
 * The walk descends `config` and `DEFAULT_CONFIG` **together**, which is what lets it
 * reach nested groups. Both structures carry the same nesting, so their values can be
 * compared in step.
 *
 * Descent requires a plain object on **both** sides. That excludes arrays — `entities` has
 * no per-index shipped default to descend into, so walking it could only do harm — and it
 * excludes any key the defaults do not describe, such as the `column:` block, whose own
 * keys are coerced during view resolution instead. Neither kind of key the block holds
 * reaches this walk, and the two are coerced by different resolvers against different
 * tables: `resolveEffectiveConfig` hoists the ones that override a top-level option and
 * coerces them against `DEFAULT_CONFIG`, while the column-only keys are coerced on read
 * by `resolveColumnOption` against `COLUMN_DEFAULTS`.
 *
 * **Nested groups are copied, never written through.** Home Assistant hands cards a frozen
 * configuration. `mergeConfig` rebuilds any block the user also wrote, so those are safe to
 * touch — but a block the user did not mention is still `DEFAULT_CONFIG`'s own object by
 * reference, and writing into that would edit the defaults for every card in the process.
 * Rebuilding changed groups covers both cases without having to tell them apart.
 *
 * @param config - Configuration to normalize in place
 * @returns The same object, for chaining alongside `normalizeNumericOptions`
 */
export function normalizeLengthOptions(config: Types.Config): Types.Config {
  coerceLengthsAgainst(
    config as unknown as Record<string, unknown>,
    DEFAULT_CONFIG as unknown as Record<string, unknown>,
  );

  return config;
}

/**
 * Recursive half of {@link normalizeLengthOptions}.
 *
 * Writes only changed values. Nested callers use the return value to attach rebuilt
 * objects only when needed.
 *
 * Every value is coerced under its option path — `weather.date.icon_size`, not
 * `icon_size` — which is how the tables that name options find a nested one, and how a
 * nested key that shares a top-level option's name is kept from being taken for it.
 *
 * @param target - Configuration level to normalize in place
 * @param defaults - The matching level of `DEFAULT_CONFIG`
 * @param parent - Option path of this level, or `undefined` at the top
 * @returns Whether anything at or below this level changed
 */
function coerceLengthsAgainst(
  target: Record<string, unknown>,
  defaults: Record<string, unknown>,
  parent?: string,
): boolean {
  let changed = false;

  for (const key of Object.keys(target)) {
    const value = target[key];
    const shipped = defaults[key];
    const path = parent === undefined ? key : `${parent}.${key}`;

    if (isPlainObject(value) && isPlainObject(shipped)) {
      const rebuilt = { ...value };

      if (coerceLengthsAgainst(rebuilt, shipped, path)) {
        target[key] = rebuilt;
        changed = true;
      }

      continue;
    }

    const coerced = coercePixelLengthAgainst(shipped, value, path);

    if (coerced !== value) {
      target[key] = coerced;
      changed = true;
    }
  }

  return changed;
}

/**
 * Whether a value is a plain object, i.e. something with named keys to descend into.
 *
 * @param value - Value to test
 * @returns `true` for a non-null, non-array object
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A calendar's `rules` as the card reads them: each an object whose `words` hold something other
 * than whitespace, with a `match` the card knows (`anywhere` stored as nothing), a label written as
 * a value or a list, and a color as a string. Anything else in a rule is left out, and a rule
 * without words is dropped, since it could match every title. No rules is `undefined`, so an entry
 * that writes none reads as it did before rules existed.
 *
 * @param value - `rules` as written
 * @returns The rules, or `undefined`
 */
export function normalizeRules(value: unknown): ReadonlyArray<Types.TitleRule> | undefined {
  if (!Array.isArray(value)) return undefined;
  const rules: Types.TitleRule[] = [];
  for (const item of value) {
    if (!isPlainObject(item)) continue;
    const { words, match, label, color } = item;
    if (typeof words !== 'string' || words.trim() === '') continue;
    const mode = filterMatchOf(match);
    rules.push({
      words,
      ...(mode !== 'anywhere' && { match: mode }),
      // An empty list is a label too: it draws none, so a rule can take the calendar's away.
      ...(((typeof label === 'string' && label.trim() !== '') || Array.isArray(label)) && {
        label: label as Types.TitleRule['label'],
      }),
      ...(typeof color === 'string' && color.trim() !== '' && { color: color.trim() }),
    });
  }
  return rules.length > 0 ? rules : undefined;
}

/**
 * Normalizes entity configuration to ensure consistent format.
 *
 * The entries come from YAML, so their types are what the card expects rather than what it is
 * guaranteed: a `name` may be a number, and the list itself may not be an array. Every runtime
 * check below stays for that reason, whatever the parameter type says.
 */
export function normalizeEntities(
  entities: Array<string | Types.EntityConfig>,
): Array<Types.EntityConfig> {
  if (!Array.isArray(entities)) {
    return [];
  }

  return entities
    .map((item) => {
      if (typeof item === 'string') {
        return {
          entity: item,
          color: undefined,
          accent_color: undefined,
          label_icon_color: undefined,
        };
      }
      // Let malformed YAML entries reach the `.filter(Boolean)` instead of throwing.
      if (item && typeof item === 'object' && item.entity) {
        // A key left out of this list never reaches `_matchedConfig`, so its option is inert.
        // `satisfies` makes that a `tsc` error rather than a silent drop; it cannot see a key
        // copied from the wrong field of the same type.
        return {
          entity: item.entity,
          // Trimmed, and blank or not a string at all is no name: a name that would draw as
          // nothing must not stand in for the one Home Assistant holds.
          name:
            typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : undefined,
          // Only a boolean decides: anything else is unset, so the first block that does set it
          // wins (`configuredShowInLegend`).
          show_in_legend:
            typeof item.show_in_legend === 'boolean' ? item.show_in_legend : undefined,
          // The same: only a boolean decides (`configuredHiddenByDefault`).
          hidden_by_default:
            typeof item.hidden_by_default === 'boolean' ? item.hidden_by_default : undefined,
          // Trimmed, and blank or not a string is no lane: the entry draws into its calendar's.
          lane:
            typeof item.lane === 'string' && item.lane.trim() !== '' ? item.lane.trim() : undefined,
          // The editor's legacy reading only (`rendering/editor/legacy-identities.ts`).
          belongs_to:
            typeof item.belongs_to === 'string' && item.belongs_to.trim() !== ''
              ? item.belongs_to.trim()
              : undefined,
          // Stamped by `config/profiles.ts` › `flattenProfiles`, which wrote these entries.
          show_avatar: typeof item.show_avatar === 'boolean' ? item.show_avatar : undefined,
          _ownerId: typeof item._ownerId === 'string' ? item._ownerId : undefined,
          _lookFrom: typeof item._lookFrom === 'string' ? item._lookFrom : undefined,
          label: item.label,
          // Unknown label types fall back to the legacy value-label behavior.
          label_type: Helpers.isLabelType(item.label_type) ? item.label_type : undefined,
          color: item.color || undefined,
          accent_color: item.accent_color || undefined,
          label_icon_color: item.label_icon_color || undefined,
          // A length a picture can be drawn at, as a row's height is: a bare number is pixels,
          // and a percentage, a keyword or a negative size draws the picture as tall as the text,
          // as an unset size does, rather than at its own natural size.
          label_image_size: toValidRowHeight(item.label_image_size),
          // A number above 0, or a string that reads as one; anything else draws at the card's
          // size, as an unset scale does.
          text_scale: toValidNumber(item.text_scale, Number.MIN_VALUE),
          show_time: item.show_time,
          show_location: item.show_location,
          location_icon: item.location_icon || undefined,
          show_description: item.show_description,
          // A countdown setting the card would not read is no setting, so the card's applies, as
          // an unset one does: `show_countdown` takes a boolean or `once_per_day`, a limit a
          // number of days from 0, and each switch a boolean.
          show_countdown:
            typeof item.show_countdown === 'boolean' ||
            item.show_countdown === Constants.COUNTDOWN_ONCE_PER_DAY
              ? item.show_countdown
              : undefined,
          show_countdown_allday:
            typeof item.show_countdown_allday === 'boolean'
              ? item.show_countdown_allday
              : undefined,
          countdown_max_days: toValidNumber(item.countdown_max_days, 0),
          countdown_exact_days:
            typeof item.countdown_exact_days === 'boolean' ? item.countdown_exact_days : undefined,
          show_time_left:
            typeof item.show_time_left === 'boolean' ? item.show_time_left : undefined,
          // Only a boolean decides; anything else follows the card, as an unset value does.
          show_weather: typeof item.show_weather === 'boolean' ? item.show_weather : undefined,
          compact_events_to_show: toValidNumber(item.compact_events_to_show, 0),
          blocklist: item.blocklist,
          allowlist: item.allowlist,
          filter_field: item.filter_field,
          filter_match: item.filter_match,
          replace_field: item.replace_field,
          replace_pattern: item.replace_pattern,
          replace_with: item.replace_with,
          year_field: item.year_field,
          year_pattern: item.year_pattern,
          split_multiday_events: item.split_multiday_events,
          // Only `true` tints a calendar's days.
          day_tint: item.day_tint === true ? true : undefined,
          multiday_banners: item.multiday_banners,
          event_type: item.event_type,
          days_of_week: item.days_of_week,
          allday_expires_at: item.allday_expires_at,
          // Kept as written, a number included: `resolveStartWindow` reports what it cannot read.
          starts_after: item.starts_after,
          starts_before: item.starts_before,
          visibility: normalizeVisibility(item.visibility),
          // Only `true` makes an entry private; anything else shows its events as usual.
          private: item.private === true ? true : undefined,
          rules: normalizeRules(item.rules),
          // Stamps `events.ts` › `entryForTitle` puts on its copies; never read from YAML.
          _matchedRule: undefined,
          _baseEntry: undefined,
        } satisfies Types.EveryMember<Types.EntityConfig>;
      }
      return null;
    })
    .filter(Boolean) as Array<Types.EntityConfig>;
}

/**
 * A configuration as it could have been written. One the card already read, handed back whole,
 * carries its flattened children beside its profiles: they are the profiles', and read again from
 * them.
 *
 * @param raw - The configuration
 * @returns It, the same object where nothing was read into it
 */
export function withoutReading(
  raw: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  if (!Helpers.hasOwn(raw, '_profiles')) return raw;
  const rest: Record<string, unknown> = { ...raw };
  for (const key of ['entities', 'todo_lists', '_profiles']) delete rest[key];
  return rest;
}

/**
 * The card's configuration as its runtime reads it (backlog item 821): migrated into profiles
 * (`config/migrate.ts`), whatever shape it was written in, with the profiles flattened into
 * `entities` and `todo_lists` in the shape every reader takes (`config/profiles.ts`). The
 * profiles themselves come beside it, for {@link applyProfiles} to stamp once defaults are merged.
 *
 * @param raw - The configuration as written
 * @returns The configuration to read, the profiles, and what the upgrade did
 */
export function readProfileConfig(raw: Readonly<Record<string, unknown>>): {
  readonly config: Record<string, unknown>;
  readonly profiles: Types.ProfileProjection;
  readonly migration: Migrate.Migration;
} {
  const migration = Migrate.migrate(withoutReading(raw));
  const flat = Profiles.flattenProfiles(
    migration.config.profiles,
    migration.config.accent_color,
    toValidRowHeight,
    migration.config.duplicate_accent_color,
  );
  return {
    config: { ...migration.config, entities: flat.entities, todo_lists: flat.todo_lists },
    profiles: flat.projection,
    migration,
  };
}

/**
 * Stamps the card's profiles on its configuration (`Config._profiles`), for everything that reads
 * them, `todos.js` among them. Call it once, after `normalizeEntities`.
 *
 * @param config - The card's configuration, its entries normalized; changed in place
 * @param profiles - The profiles, from {@link readProfileConfig}
 */
export function applyProfiles(config: Types.Config, profiles: Types.ProfileProjection): void {
  Object.assign(config, { _profiles: profiles });
}

/**
 * Whether the configuration lists a calendar in the calendar filter, as far as it says.
 *
 * `show_in_legend` belongs to the calendar rather than to one block, as `name` does, so this
 * reads the whole list: the first block of the calendar that sets a boolean decides. The editor
 * keeps every block of a calendar holding the same value; this settles hand-written YAML that
 * sets it two ways. Reads a configuration the card normalized or one the editor holds as
 * written, so bare ids and malformed entries pass.
 *
 * @param entities - The card's `entities` list
 * @param entityId - The calendar
 * @returns The first boolean any block of that calendar sets, or `undefined` where none does
 */
export function configuredShowInLegend(
  entities: ReadonlyArray<unknown> | undefined,
  entityId: string,
): boolean | undefined {
  return configuredCalendarFlag(entities, entityId, 'show_in_legend');
}

/**
 * Whether the configuration starts a calendar hidden in the calendar filter, as far as it says.
 * Read across the whole list, the first block of the calendar that sets a boolean deciding, as
 * {@link configuredShowInLegend} reads its option.
 *
 * @param entities - The card's `entities` list
 * @param entityId - The calendar
 * @returns The first boolean any block of that calendar sets, or `undefined` where none does
 */
export function configuredHiddenByDefault(
  entities: ReadonlyArray<unknown> | undefined,
  entityId: string,
): boolean | undefined {
  return configuredCalendarFlag(entities, entityId, 'hidden_by_default');
}

/**
 * The first boolean any block of a calendar sets for one of the switches that belong to the
 * calendar rather than to a block.
 *
 * @param entities - The card's `entities` list
 * @param entityId - The calendar
 * @param key - The switch
 * @returns The first boolean, or `undefined` where no block sets one
 */
function configuredCalendarFlag(
  entities: ReadonlyArray<unknown> | undefined,
  entityId: string,
  key: 'show_in_legend' | 'hidden_by_default',
): boolean | undefined {
  if (!Array.isArray(entities)) return undefined;

  for (const entry of entities) {
    if (entry === null || typeof entry !== 'object') continue;

    const block = entry as { entity?: unknown } & Partial<Record<typeof key, unknown>>;
    const value = block[key];
    if (block.entity === entityId && typeof value === 'boolean') return value;
  }

  return undefined;
}

/**
 * Serialize an entity list so two lists can be compared without naming their fields.
 *
 * Key order is normalized because the same YAML can reach us with its keys in any order,
 * but element order is deliberately preserved: listing one calendar twice with different
 * filters is a supported pattern, and those copies are processed independently.
 *
 * Being field-agnostic is the point. A hand-written field list would silently stop
 * covering the next per-calendar option somebody adds.
 *
 * @param entities Entity list, normalized or raw
 * @returns Stable string that changes if and only if some entity field changes
 */
function serializeEntities(entities: Array<string | Types.EntityConfig> | undefined): string {
  return JSON.stringify(
    (entities || []).map((item) => {
      const entity = typeof item === 'string' ? { entity: item } : item;
      const record = entity as unknown as Record<string, unknown>;
      return Object.keys(record)
        .sort()
        .map((key) => [key, record[key]]);
    }),
  );
}

/**
 * Top-level options read while events are **processed**, not while they are rendered.
 *
 * 🚨 Registering a key here is what makes a card-level change to it take effect. The
 * distinction is not "is this option also per-calendar" — `show_time`, `show_location`
 * and `split_multiday_events` are all of those and none belongs here, because they are
 * applied at render time from the `_matchedConfig` stamp and so need no reprocessing.
 * What matters is *when the value is read*: an option consulted inside `processEvents`
 * is baked into `this.events`, and a later edit to it cannot reach the screen until the
 * payload is run through processing again.
 *
 * Forgetting this registration is silent — the card keeps rendering the previous
 * filter until the next scheduled refresh, a reload, or an unrelated entity edit.
 * `tests/entity-config-reprocess.test.ts` scans the filter path's source and fails if a
 * key is read there without being listed here.
 */
export const PROCESSING_TIME_KEYS: ReadonlyArray<keyof Types.Config> = ['event_type'];

/**
 * Determine if per-calendar configuration changed without moving the fetch window.
 *
 * Per-calendar options are not applied at render time — they are stamped onto each event
 * as `_matchedConfig` during processing, which happens only on the fetch path, and the
 * readers prefer that stamp over the live config. So an edit to a label, a color or a
 * filter needs the raw payload reprocessed even though the API request is unchanged.
 *
 * The same is true of the card-level half of a processing-time option, which is why
 * {@link PROCESSING_TIME_KEYS} is consulted here as well as the entity list. Only the
 * entity list was compared until `event_type` arrived, so a card-wide filter change
 * reprocessed nothing at all.
 *
 * Callers should reprocess rather than refetch: neither the event cache key nor the
 * instance ID contains anything but entity IDs, so the cached payload is still valid.
 *
 * @param previous Previous configuration
 * @param current Current configuration
 * @returns True when the entity list or a processing-time option changed
 */
export function hasEntityProcessingChanged(
  previous: Partial<Types.Config> | undefined,
  current: Types.Config,
): boolean {
  if (!previous || Object.keys(previous).length === 0) {
    return false;
  }

  if (serializeEntities(previous.entities) !== serializeEntities(current.entities)) {
    return true;
  }

  return PROCESSING_TIME_KEYS.some((key) => previous[key] !== current[key]);
}

/**
 * Determine if configuration changes affect data retrieval
 */
export function hasConfigChanged(
  previous: Partial<Types.Config> | undefined,
  current: Types.Config,
): boolean {
  if (!previous || Object.keys(previous).length === 0) {
    return true;
  }

  // Entity colors are styling only and do not require an API data refresh.
  const previousEntityIds = (previous.entities || [])
    .map((e) => (typeof e === 'string' ? e : e.entity))
    .sort()
    .join(',');

  const currentEntityIds = (current.entities || [])
    .map((e) => (typeof e === 'string' ? e : e.entity))
    .sort()
    .join(',');

  const refreshIntervalChanged = previous?.refresh_interval !== current?.refresh_interval;

  const dataChanged =
    previousEntityIds !== currentEntityIds ||
    previous.days_to_show !== current.days_to_show ||
    previous.start_date !== current.start_date ||
    // Deliberately unconditional, and deliberately inconsistent with the exclusions
    // below. `first_day_of_week` only moves the fetch window when `start_date` is
    // week-relative; with an absolute date — or with none at all, which is the
    // default — `getTimeWindow` returns a byte-identical window, so the refresh it
    // triggers is waste by the very standard those exclusions set. It is kept anyway:
    // narrowing it means re-deriving "is this start date week-relative" here, and a
    // wrong predicate serves a stale window rather than merely re-fetching a fresh
    // one. One avoidable request is the cheaper failure. Do not narrow this without
    // `getBaseCacheKey` (`src/utils/events.ts`) and `generateDeterministicId`
    // (`src/utils/helpers.ts`) in view — both were made weekday-aware to close real
    // staleness bugs, so this is the conservative end of a settled trade-off. Those two
    // identify the query, and count the resolved weekday only where it moves the window
    // (`firstDayKeyPart`); this only decides whether to ask again, so an edit between
    // equivalent settings, `system` and the weekday it resolves to, asks once, into the
    // entry both already share.
    previous.first_day_of_week !== current.first_day_of_week;

  // `show_past_events` and `filter_duplicates` are deliberately absent. Both are
  // applied inside `groupEventsByDay`, which runs from an unmemoized getter on every
  // render, so a new config object is all either one needs. Neither reaches
  // `getTimeWindow`, so toggling one produced a byte-identical Home Assistant request
  // — the refresh spent a network round-trip and a loading state to re-fetch data the
  // cache already held. See `src/config/view.ts` (render-side filter classification).

  if (dataChanged || refreshIntervalChanged) {
    Logger.debug('Configuration change requires data refresh');
  }

  return dataChanged || refreshIntervalChanged;
}

//-----------------------------------------------------------------------------
// INITIALIZATION HELPERS
//-----------------------------------------------------------------------------

/**
 * Rank up to three available calendars by their current or next event in the starter's window.
 * The states already carry these hints in the home's wall time, so the picker need not fetch.
 */
function findPickerCalendars(states: unknown, timeZone?: string): string[] {
  if (!Helpers.isConfigBlock(states)) return [];

  // Home Assistant formats both bounds as YYYY-MM-DD HH:mm:ss, with no offset.
  const timestamp = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;
  const now = pickerWallTime(timeZone);
  // eslint-disable-next-line zone/local-time -- zone: a UTC instant, written with its Z
  const windowEnd = new Date(`${now.slice(0, 10)}T00:00:00Z`);
  windowEnd.setUTCDate(windowEnd.getUTCDate() + PICKER_DAYS);
  const exclusiveEnd = `${windowEnd.toISOString().slice(0, 10)} 00:00:00`;
  let first: string | undefined;
  const ranked: { id: string; start: string }[] = [];
  for (const [id, entity] of Object.entries(states)) {
    if (!id.startsWith('calendar.') || !Helpers.isConfigBlock(entity)) continue;
    if (entity.state !== 'on' && entity.state !== 'off') continue;
    first ??= id;
    if (!Helpers.isConfigBlock(entity.attributes)) continue;
    const { start_time: start, end_time: end } = entity.attributes;
    if (typeof start !== 'string' || typeof end !== 'string') continue;
    if (!timestamp.test(start) || !timestamp.test(end) || start >= end) continue;
    if (end <= now || start >= exclusiveEnd) continue;
    ranked.push({ id, start });
  }

  ranked.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return ranked.length
    ? ranked.slice(0, PICKER_ACCENTS.length).map(({ id }) => id)
    : first
      ? [first]
      : [];
}

function pickerWallTime(timeZone?: string): string {
  const now = new Date();
  const format = (zone?: string): string =>
    // eslint-disable-next-line zone/local-time -- zone: Home Assistant's own zone, as its states are written
    now.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'medium', timeZone: zone });
  try {
    return format(timeZone);
  } catch (error) {
    if (!(error instanceof RangeError) || timeZone === undefined) throw error;
    Logger.debug('Picker time zone is not supported; using the browser time zone', timeZone);
    return format();
  }
}

/**
 * The home's weather entity, when there is exactly one that works.
 *
 * Several mean a choice this code cannot make for the user, such as a second home or a provider
 * kept for comparison, and the first one listed is an accident of setup order. So with two or
 * more it answers nothing, and the caller leaves weather out. One that is `unavailable` or
 * `unknown` gives no forecast and is no choice, so it is not counted.
 *
 * @param states - Home Assistant's `hass.states`, treated as possibly malformed
 * @returns The only working `weather.*` entity id, or `undefined`
 */
export function findWeatherEntity(states: unknown): string | undefined {
  if (!Helpers.isConfigBlock(states)) return undefined;
  const weather = Object.keys(states).filter((entityId) => {
    if (!entityId.startsWith('weather.')) return false;
    const entity = states[entityId];
    const state = Helpers.isConfigBlock(entity) ? entity.state : undefined;
    return state !== 'unavailable' && state !== 'unknown';
  });
  return weather.length === 1 ? weather[0] : undefined;
}

/**
 * Grid layout hint attached to the card picker suggestion.
 *
 * Full width avoids cramped text wrapping in the picker. No rows are named: `'auto'` would switch off
 * the height a card has by itself (`utils/default-height.ts`).
 */
const SUGGESTION_GRID_OPTIONS = {
  columns: 'full',
};

/** Pick up to three available lists without requesting their items. */
function suggestionLists(states: Types.Hass['states']): string[] {
  const withItems: string[] = [];
  const empty: string[] = [];
  for (const id of Object.keys(states).filter(isTodoListId).sort()) {
    const state = states[id]?.state;
    if (typeof state !== 'string' || !/^\d+$/.test(state)) continue;
    (Number(state) > 0 ? withItems : empty).push(id);
  }
  return [...withItems, ...empty].slice(0, 3);
}

function twoDayOptions(weatherEntity: string | undefined): Record<string, unknown> {
  const forecast = () => ({ position: 'both', event: { show_conditions: false } });
  return {
    view: 'time_grid',
    days_to_show: 2,
    toolbar: { show: true, overlay: true },
    day_tap_action: { action: Constants.ADD_EVENT_ACTION },
    show_progress_bar: true,
    time_grid: { ...twoDayGrid(), ...(weatherEntity ? { weather: forecast() } : {}) },
    ...(weatherEntity
      ? {
          weather_entity: weatherEntity,
          agenda: { list: { weather: forecast() }, day_cards: { weather: forecast() } },
        }
      : {}),
  };
}

function everythingOptions(
  weatherEntity: string | undefined,
  lists: string[],
): Record<string, unknown> {
  const dateWeather = () => (weatherEntity ? { weather: { position: 'date' } } : {});
  return {
    view: 'month',
    days_to_show: 7,
    filter_duplicates: true,
    show_week_numbers: 'iso',
    show_progress_bar: true,
    day_tap_action: { action: Constants.ADD_EVENT_ACTION },
    toolbar: { show: true, legend: 'chips', refresh: false, overlay: true },
    agenda: {
      lanes: true,
      list: { event_background_opacity: 14, ...dateWeather() },
      day_cards: { event_background_opacity: 15, ...dateWeather() },
    },
    time_grid: { lanes: true, ...dateWeather() },
    month: {
      weekday_font_size: '14px',
      // A narrow month grows with its day's list, up to ten rows of a section. Six weeks under a toolbar
      // of two rows take about 480px, so in much less a day is nothing but "+1 more".
      day_list: { narrow_card_max_height: '632px' },
    },
    ...(weatherEntity ? { weather_entity: weatherEntity } : {}),
    ...(lists.length ? { todos: { sidebar: 'open' } } : {}),
  };
}

/**
 * A profile for each to-do list, the list alone under it (backlog item 895), kept out of the lanes
 * where a calendar's lanes should stay the calendars'. A profile that is one list under the list's own name
 * draws no avatar before its to-dos (`todos/list-avatar.ts` › `standsForList`).
 *
 * @param lists - `todo.*` entity ids
 * @param lane - Whether each profile takes a lane of its own, where a layout draws lanes
 * @returns The profiles
 */
function listProfiles(lists: ReadonlyArray<string>, lane: boolean): Record<string, unknown>[] {
  return lists.map((entity) => ({ ...(lane ? {} : { lane: false }), todo_lists: [entity] }));
}

/**
 * The card's type and configuration version, which every starter opens with.
 *
 * The `-dev` suffix must stay a plain string literal; the build rewrites that exact
 * literal to the production element name.
 *
 * @returns A new object each call
 */
function cardShell(): Record<string, unknown> {
  return { type: 'custom:calendar-card-pro-dev', config_version: CURRENT_CONFIG_VERSION };
}

/**
 * Build the opinionated starting configuration for a set of calendar entities.
 *
 * Shared by the card picker and the entity suggestion. An entity suggestion keeps the
 * selected calendar in the simplest valid form, an entity ID.
 *
 * @param entities - Calendar entity IDs to pre-fill
 * @returns A ready-to-use card configuration
 */
function buildDefaultCardConfig(entities: ReadonlyArray<string>): Record<string, unknown> {
  return {
    ...cardShell(),
    profiles: entities.map((entity) => ({ calendars: [entity] })),
    days_to_show: PICKER_DAYS,
  };
}

/** The day count the card picker's stub writes (`getStubConfig`), which Quick Setup reads. */
export const PICKER_DAYS = 3;
const PICKER_ACCENTS = ['#1e88e5', '#f4511e', '#0b8f6a'] as const;

/**
 * Rebuild the picker starter from its recorded calendar IDs, without looking at live states. Each
 * calendar is a profile of its own, in the picker's color for it, written on the profile as a card
 * of profiles writes a color.
 *
 * @param calendars - The calendars the picker chose
 * @returns The starter; without calendars, a card of none
 */
export function pickerStarter(calendars: readonly string[]): Record<string, unknown> {
  const plain = buildDefaultCardConfig(calendars);
  if (!calendars.length) return plain;
  return {
    ...plain,
    profiles: calendars.map((entity, index) => ({
      color: PICKER_ACCENTS[index],
      calendars: [entity],
    })),
    toolbar: { show: true, refresh: false },
    agenda: { mode: 'column_list' },
    event_gap: '3px',
    event_spacing: '3px',
    event_background_opacity: 12,
    vertical_line_width: '3px',
    show_location: false,
    day_font_size: '24px',
    [PICKER_CALENDAR_KEY]: [...calendars],
  };
}

/**
 * Generate the By card picker's preview and the configuration it opens in the editor: up to three
 * calendars, or, in a home without one, up to three of its to-do lists, each under a profile of
 * its own, so the preview shows the lists rather than an empty card.
 *
 * @param hass - Home Assistant, or its states
 * @returns The starter
 */
export function getStubConfig(hass: unknown): Record<string, unknown> {
  const input = Helpers.isConfigBlock(hass) ? hass : {};
  const timeZone = Helpers.isConfigBlock(input.config) ? input.config.time_zone : undefined;
  const states = input.states ?? input;
  const starter = pickerStarter(
    findPickerCalendars(states, typeof timeZone === 'string' ? timeZone : undefined),
  );
  if (Array.isArray(starter.profiles) && starter.profiles.length > 0) return starter;
  const lists = Helpers.isConfigBlock(states)
    ? suggestionLists(states as Types.Hass['states'])
    : [];
  return lists.length ? { ...starter, profiles: listProfiles(lists, true) } : starter;
}

/** A By entity starter's name, as the key of its words among the card's strings. */
export type StarterName =
  | 'starterSimpleAgenda'
  | 'starterTwoDays'
  | 'starterEverything'
  | 'starterTodos'
  | 'starterTodosCalendars';

/**
 * The starters offered on a to-do list (backlog item 898): the list alone, which a card of lists
 * alone draws as its To-dos view, and, where the home has an available calendar, the list beside
 * up to three calendars, chosen as the card picker chooses them (`findPickerCalendars`). The list
 * is a profile of its own, after the calendars' and out of their lanes, as Everything writes its
 * lists; every profile takes the card's Automatic color.
 *
 * @param hass - Home Assistant, whose states hold the list
 * @param entityId - The list picked
 * @param name - Each starter's name, by the key of its words
 * @returns One or two starters
 */
function todoStarters(
  hass: Types.Hass,
  entityId: string,
  name: (key: StarterName) => string,
): Types.EntitySuggestion[] {
  const timeZone = Helpers.isConfigBlock(hass.config) ? hass.config.time_zone : undefined;
  const calendars = findPickerCalendars(
    hass.states,
    typeof timeZone === 'string' ? timeZone : undefined,
  );
  const grid_options = { ...SUGGESTION_GRID_OPTIONS };
  const toolbar = () => ({ show: true });
  const alone: Types.EntitySuggestion = {
    label: name('starterTodos'),
    config: {
      ...cardShell(),
      profiles: listProfiles([entityId], true),
      toolbar: toolbar(),
      grid_options,
    },
  };
  if (!calendars.length) return [alone];
  const beside = buildDefaultCardConfig(calendars);
  return [
    alone,
    {
      label: name('starterTodosCalendars'),
      config: {
        ...beside,
        profiles: [...(beside.profiles as unknown[]), ...listProfiles([entityId], false)],
        toolbar: toolbar(),
        grid_options: { ...SUGGESTION_GRID_OPTIONS },
      },
    },
  ];
}

/**
 * Offer three dashboard starters on the selected calendar, or those `todoStarters` offers on a
 * to-do list. Home Assistant mounts and saves the
 * same recipes, so each keeps its own date span rather than sharing a preview-only one.
 * Home Assistant prefixes these labels with the registered card name and displays them verbatim,
 * so each is named through `name`, in the user's language (`translations/starter-names.ts`).
 *
 * @param hass - Home Assistant, treated as possibly malformed
 * @param entityId - The entity picked
 * @param name - Each starter's name, by the key of its words
 * @returns The starters, or `null` for an entity they do not start from
 */
export function getEntitySuggestion(
  hass: Types.Hass | null | undefined,
  entityId: string,
  name: (key: StarterName) => string,
): Types.EntitySuggestion[] | null {
  const calendar = typeof entityId === 'string' && entityId.split('.')[0] === 'calendar';
  if (!calendar && !isTodoListId(entityId)) {
    return null;
  }

  if (!hass || typeof hass !== 'object') {
    return null;
  }

  const states = hass.states;
  if (!states || typeof states !== 'object' || !states[entityId]) {
    return null;
  }

  if (!calendar) return todoStarters(hass, entityId, name);

  const weatherEntity = findWeatherEntity(states);
  const config = (options: Record<string, unknown>) => ({
    ...buildDefaultCardConfig([entityId]),
    ...options,
    grid_options: { ...SUGGESTION_GRID_OPTIONS },
  });
  // Its lists each under a profile of their own, after the calendar's, as a card of profiles
  // writes them: at the top level they would read as an older card's.
  const everything = (lists: string[]) => {
    const built: Record<string, unknown> = config(everythingOptions(weatherEntity, lists));
    return {
      ...built,
      profiles: [...(built.profiles as unknown[]), ...listProfiles(lists, false)],
    };
  };

  return [
    {
      label: name('starterSimpleAgenda'),
      config: config(simpleAgenda()),
    },
    {
      label: name('starterTwoDays'),
      config: config(twoDayOptions(weatherEntity)),
    },
    {
      label: name('starterEverything'),
      config: everything(suggestionLists(states)),
    },
  ];
}
