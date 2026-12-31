/**
 * Type definitions for Calendar Card Pro
 */

// Type-only, so this module keeps zero runtime dependencies.
import type { MinuteStep } from './minute-step';
import type { LabelType, WrittenLabel } from '../utils/helpers';
import type { VisibilityCondition } from '../utils/visibility';

// -----------------------------------------------------------------------------
// CORE CONFIGURATION
// -----------------------------------------------------------------------------

/** Which lanes a viewer sees on this device, wherever a view draws lanes. */
export interface LanesShown {
  /**
   * The lanes left out, by key (`utils/lanes.ts` › `laneKey`): their events share one lane, "Others".
   * Kept by who is left out, so somebody added to the card later has a lane.
   */
  readonly without: ReadonlyArray<string>;
  /** Whether that shared lane is drawn. Where not, its events are drawn only while lanes are off. */
  readonly others: boolean;
}

/** Main configuration interface for the card. */
export interface Config {
  // Core settings
  config_version?: number;
  /** The id the visual editor gave the card, which tells it from others (`card-pairing.ts`). */
  card_id?: string;
  entities: Array<string | EntityConfig>;
  view: EffectiveView;
  start_date?: string;
  days_to_show: number;
  /** Whether days in a height the card is given go on past `days_to_show` ({@link Scrolling}). */
  scroll: Scrolling;
  compact_days_to_show?: number;
  compact_events_to_show?: number;
  compact_events_complete_days?: boolean;
  /** Which end of the list comes first. List view only; see {@link EventOrder}. */
  event_order: EventOrder;
  /**
   * Rows left out from the top of a list, so a second card can continue where a first one
   * stopped. Counted in display order after every filter, duplicates and each calendar's cap,
   * and in force expanded too. List view only.
   */
  skip_first_events?: number;
  show_empty_days: boolean;
  show_empty_today: boolean;
  hide_when_empty: boolean;
  empty_day_text?: string;
  /**
   * `true` matches copies on title, start, end and location; `ignore_location` on the first
   * three; `merge_locations` as `ignore_location`, listing every copy's location on the row kept.
   */
  filter_duplicates: boolean | 'ignore_location' | 'merge_locations';
  /**
   * Accent color for a row that `filter_duplicates` collapsed across two or more
   * **distinct** calendars, replacing the first-listed calendar's own accent.
   *
   * Answers a different question from the labels that such a row carries. The labels say
   * *who* the event belongs to and scale to as many calendars as share it; this says only
   * *that* it is shared, which is a binary and so needs no second color per combination.
   * The two compose — a glanceable marker plus a precise one — and this is why a single
   * color is enough where a color per combination could never be.
   *
   * Left unset the row keeps the first-listed calendar's accent, which is the behavior
   * every release before v4.2 had.
   */
  duplicate_accent_color?: string;
  split_multiday_events: boolean;
  /**
   * Whether grid view draws a timed event a full day or longer as one banner in its all-day
   * band, rather than as a block in every column it touches. The event stays timed: its times
   * sit at the banner's ends and in the popover. Grid view only; on by default.
   */
  multiday_banners: boolean;
  /**
   * Whether each calendar, or each lane an entry's `lane` names, keeps a fixed place in every
   * day (`utils/lanes.ts`): a column of its own in list view, a row in column view, a slice of
   * each day's hours in grid view. Month view ignores it. Off by default, which draws every
   * layout as it was before the option existed.
   */
  lanes: boolean;
  /**
   * The narrowest a lane may be, in pixels: in list view the width below which its lanes scroll
   * sideways or give way to the plain list (`lanes_fallback`); in grid view, which has a default
   * of its own, the width a day needs for each of its lanes before the card sheds a day.
   */
  min_lane_width: number;
  /** What list view does once its lanes no longer fit at `min_lane_width`. */
  lanes_fallback: LanesFallback;
  /**
   * The day line (`config/day-line.ts`): a neutral line through each List and Columns day's items
   * on a card with to-do lists. `auto` draws it where a list shows on calendar days, `true` on any
   * card with lists, `false` nowhere. A card without lists never draws it.
   */
  day_line: DayLine;
  /**
   * Set by the card on the configuration a List or Columns page is drawn with while it draws the
   * day line, never written (`DayLine.withDayLine`): `anchorToday` while the today indicator's
   * vertical position is measured within the date rather than the whole date cell.
   */
  readonly _dayLine?: { readonly anchorToday: boolean };
  /**
   * Set by the card on the configuration Grid is drawn with while the height a host gives it leaves
   * less than two hours under its dates and its all-day band, never written (`GridRoom.low`): the
   * dates then take one line, each with a count of its all-day items, and there is no band.
   */
  readonly _gridLow?: boolean;
  /** Whether Grid keeps its hours as tall as they were set in a height the card has by itself. */
  readonly _gridKeepsHours?: boolean;
  /**
   * Set by the card on the configuration Grid is drawn with where it scrolls through the whole day,
   * never written (`ViewConfig.wholeDay`): midnight to midnight is drawn, and `start_time` and
   * `end_time` say which of its hours are in view.
   */
  readonly _gridWholeDay?: boolean;
  /**
   * Set by the card while its lists put to-dos on its days, never written (backlog item 619):
   * whether List and Columns draw the day line there, which decides how far a to-do's ring reaches
   * past an event's accent bar, and so how much later every lane starts
   * (`ViewConfig.laneStartRoomPx`). `scale` is the largest a to-do's ring is drawn at there, its
   * linked calendar's `text_scale` (`calendarDayScale`).
   */
  readonly _todoDays?: {
    readonly dayLine: Readonly<Record<'list' | 'column', boolean>>;
    readonly scale: number;
  };
  /**
   * Set by the card, never written: how many of Grid's lanes the calendar filter leaves, which take
   * room in each day (`ViewConfig.laneFit`). Absent where Grid draws no lanes.
   */
  readonly _gridLanes?: number;
  /**
   * Set by the card, never written: the pixels Grid's hours are drawn at, where `time_font_size` is a
   * length only the page can resolve and Grid draws lanes, whose room is what the hours leave
   * (`ViewConfig.relativeGridFonts`).
   */
  readonly _gridTimeFontPx?: number;
  /**
   * Set by the card for what its mode menu adds, never written (`config/v8/shown.ts`): the views a
   * pick there can reach beyond the switcher's, the days and weeks to load for them, and the most
   * days a view draws at once, whatever fits.
   */
  readonly _shown?: {
    readonly reach?: ReadonlyArray<EffectiveView>;
    readonly days?: number;
    readonly weeks?: number;
    /** Whether whole months are loaded beside the weeks. */
    readonly wholeMonth?: boolean;
    readonly atMost?: Readonly<Partial<Record<EffectiveView, number>>>;
    /** Whether the height is too low for Day Cards, which draw List instead (`DayCardsFit`). */
    readonly low?: boolean;
    /**
     * Whether an open to-do sidebar, and not the card, may leave a layout too little room: it then holds
     * its fewest days rather than fall back (`ViewConfig.holdsDays`).
     */
    readonly besideLists?: boolean;
    /** Whether a host gives the card its height, so Day Cards keep to one row (`stacksDays`). */
    readonly hosted?: boolean;
    /**
     * Who has a lane of their own where a view draws lanes, as the author starts it and this device
     * chose (backlog item 970); absent where everybody has.
     */
    readonly lanesShown?: LanesShown;
  };
  event_type: EventType;
  language?: string;

  // Header
  title?: string;
  title_font_size?: string;
  title_color?: string;

  /**
   * Now & Next (backlog item 785): two lines above today's days, in Agenda and Grid, saying what is
   * on and what comes next. The whole card's, as its header is, so `VIEW_SCOPE` doesn't list it
   * though Month draws none.
   */
  now_next: boolean;
  /** How large they are where the card has room; unset, 1.5 times `event_font_size`. */
  now_next_font_size?: string;

  // Layout and spacing
  background_color: string;
  accent_color: string;
  vertical_line_width: string;
  day_spacing: string;
  event_gap: string;
  event_spacing: string;
  additional_card_spacing: string;
  /** The events area's cap under the header, as a CSS length; `none` sets none. */
  max_height: string;
  /** The events area's height under the header, as a CSS length; `auto` is its content's. */
  height: string;
  /**
   * The whole card's height, as a CSS length: its border box, the title, the toolbar and any
   * notice included, with the events area filling what they leave. `auto` is the layout's own
   * height: its content's, or Month's default. Unset, the card has a default height on a large
   * screen (`utils/default-height.ts`). A row count a Sections dashboard gives the card wins over it.
   */
  card_height?: string;
  /** The tallest the whole card may be, as a CSS length, clamping `card_height`; `none` sets none. */
  card_max_height: string;
  /**
   * `card_height` while a List card is compact, which takes `card_height` while this is unset;
   * `auto` is its events' own height. List view only; read with `resolveCompactCardSize`.
   */
  compact_card_height?: string;
  /**
   * `card_max_height` while a List card is compact, which takes `card_max_height` while this is
   * unset; `none` sets no cap. List view only; read with `resolveCompactCardSize`.
   */
  compact_card_max_height?: string;

  // Week numbers and horizontal separators
  first_day_of_week: 'sunday' | 'monday' | 'system';
  show_week_numbers: null | 'iso' | 'simple';
  show_current_week_number: boolean;
  week_number_font_size: string;
  /** Unset, the pill's number is the tile's ink, or a shade of a set background. */
  week_number_color?: string;
  /** Unset, the pill is the tile's wash. */
  week_number_background_color?: string;
  /**
   * Unset, a layout drawing lanes draws a quiet rule between two days (`LANE_DAY_RULE`), and any
   * other layout none; any width written, `0px` included, is the card's own rule.
   */
  day_separator_width?: string;
  day_separator_color: string;
  week_separator_width: string;
  /** Unset, the line is the pill's background, set or not. */
  week_separator_color?: string;
  month_separator_width: string;
  month_separator_color: string;
  /** Whether the list names the month at the start of each month rule it draws. */
  month_separator_label: boolean;
  /** The month name's color on its rule; unset, secondary text (`ViewConfig.MONTH_MARK`). */
  month_separator_label_color?: string;
  /** The month name's font size on its rule. */
  month_separator_label_font_size: string;
  /** Width of the line between two lanes in List and Columns, the whole way through. */
  lane_separator_width: string;
  /** Color of the line between two lanes. */
  lane_separator_color: string;

  // Today indicator
  today_indicator: string | boolean;
  today_indicator_position: string;
  today_indicator_color: string;
  today_indicator_size: string;

  // Date column
  date_vertical_alignment: string;
  weekday_font_size: string;
  weekday_color: string;
  day_font_size: string;
  day_color: string;
  show_month: boolean;
  month_font_size: string;
  month_color: string;
  /** A second calendar each date is also drawn in (`SECONDARY_CALENDARS`); unset draws none. */
  secondary_calendar?: string;
  weekend_weekday_color?: string;
  weekend_day_color?: string;
  weekend_month_color?: string;
  today_weekday_color?: string;
  today_day_color?: string;
  today_month_color?: string;
  /** Multiplies the size of today's whole date, the date tile with it. 1 leaves it as it is. */
  today_date_scale: number;
  /** Weight of today's whole date: a name the editor offers, a number, or `default`. */
  today_date_font_weight: string | number;
  /** Multiplies the size of every past day's date. */
  past_date_scale: number;
  /** Weight of every past day's date, as `today_date_font_weight`. */
  past_date_font_weight: string | number;
  /** Opacity, from 0 to 100, of every past day's date. 100 leaves it as it is. */
  past_date_opacity: number;

  // Event column
  event_background_opacity: number;
  past_event_opacity: number;
  show_past_events: boolean;
  /** `once_per_day` is on, leaving out repeats of the countdown above on the same day. */
  show_countdown: boolean | 'once_per_day';
  show_countdown_allday: boolean;
  /** Count every date after tomorrow in days, rather than in months and years. */
  countdown_exact_days: boolean;
  /** Count down only to events starting within this many calendar days; unset is no limit. */
  countdown_max_days?: number;
  /**
   * How long an event under way has left, "47 min left", in the place a countdown takes, which a
   * running event never has. Gives way to the day counter, as the bar does.
   */
  show_time_left: boolean;
  /**
   * A bar filled as an event runs. In list and column view an event a day or more long draws
   * "Day 2 of 3" on each row instead, in the countdown's place.
   */
  show_progress_bar: boolean;
  show_now_indicator: boolean;
  now_color: string;
  progress_bar_color: string;
  progress_bar_height: string;
  progress_bar_width?: string;
  event_icon_vertical_alignment: string;
  event_font_size: string;
  event_color: string;
  empty_day_color: string;
  show_time: boolean;
  /** Whether an event draws its calendar's label (`false` hides it from the eye; screen readers keep the name). */
  show_labels: boolean;
  /** Read through `resolveTimePosition`, which takes anything else as `below`. */
  time_position: 'below' | 'title';
  show_single_allday_time: boolean;
  show_multiday_allday_time: boolean;
  allday_badge: boolean | string;
  allday_badge_style: string;
  allday_badge_color: string;
  time_24h: boolean | 'system';
  time_two_digit_hours: boolean;
  show_end_time: boolean;
  /** Write how long each event lasts after its time, "(1 hr, 45 min)". */
  show_duration: boolean;
  time_font_size: string;
  time_color: string;
  time_icon_size: string;
  time_max_lines: number;
  show_location: boolean;
  show_location_allday: boolean;
  remove_location_country: boolean | string;
  location_font_size: string;
  location_color: string;
  location_icon_size: string;
  location_max_lines: number;
  show_description: boolean;
  show_description_allday: boolean;
  title_max_lines: number;
  scroll_long_titles: boolean;
  description_max_lines: number;
  description_font_size: string;
  description_color: string;
  description_icon_size: string;

  // Weather
  /**
   * The weather entity whose forecast every layout draws from, where its own `weather:` block
   * shows one. Each layout is off until it does. Ignored while `weather` below names an entity.
   */
  weather_entity?: string;
  /**
   * Weather as written before v6: one block for every layout, with its entity. While it names
   * an entity, List, Columns and Grid draw it as before, Month draws none, and the layouts'
   * own `weather:` blocks and `weather_entity` are ignored (`readsWeatherAsBefore`). After
   * resolving for a view (`resolveViewWeather`), it is that view's weather, entity included.
   */
  weather?: WeatherConfig;

  // Actions
  /**
   * What a tap on the card does. Besides Home Assistant's actions: `expand`, `refresh`,
   * `add-event`, `reset`, `overlay`, `back`.
   */
  tap_action: ActionConfig;
  /** What a hold on the card does, with the same actions as `tap_action`. */
  hold_action: ActionConfig;
  /**
   * What a tap on a day does where it shows no event. `add-event` opens Home Assistant's
   * new-event dialog on that day, or in a grid's time area at the hour tapped, instead of the
   * card's `tap_action`; any other action is read as `none`, which leaves such a tap to
   * `tap_action`.
   */
  day_tap_action: ActionConfig;
  /**
   * What a tap on an event does, instead of the card's `tap_action`. `details` opens Home
   * Assistant's event dialog; any of Home Assistant's own actions runs with the tapped event's
   * fields filled into it (`event-actions.ts`). `none` and the card's own actions leave a tap
   * on an event to `tap_action`.
   */
  event_tap_action: ActionConfig;
  /**
   * What a hold on an event does, instead of the card's `hold_action`, with the same actions
   * as `event_tap_action`. `none` and the card's own actions leave a hold on an event to
   * `hold_action`.
   */
  event_hold_action: ActionConfig;
  /**
   * Whether web addresses in an event row's location and description are links, which open
   * in a new tab. Only where an event has no tap or hold of its own, so a press on a link and a
   * press on its event never compete; list and column view only (`VIEW_SCOPE`).
   */
  open_links: boolean;
  /**
   * Whether the event-detail dialog may offer Edit. Narrows only: a calendar that does not
   * support updates never gets Edit, whatever this says.
   */
  allow_event_edit: boolean;
  /** Whether the event-detail dialog may offer Delete. Narrows only, like `allow_event_edit`. */
  allow_event_delete: boolean;
  /**
   * How many minutes a step of the time fields in the card's forms moves, for adding and changing
   * events and to-dos (`config/minute-step.ts`). Any minute can still be typed, and a time off the
   * step is kept as it is.
   */
  minute_step: MinuteStep;
  /**
   * Whether what is under the pointer is highlighted: a wash on an event, a to-do, a day or a
   * control while a mouse is over it, as Home Assistant's own cards do (`pointer-feedback.ts`).
   * Off, nothing answers the pointer until it presses. A To-dos row's (i) still shows under the
   * pointer, and the keyboard's focus ring is never affected.
   */
  hover_highlight: boolean;
  /**
   * Whether a press answers with a wash, a ripple or a checkbox that gives under it
   * (`pointer-feedback.ts`). Off, a press does what it always did without either.
   */
  press_animation: boolean;

  // Header toolbar
  toolbar?: ToolbarConfig;

  /**
   * The card opened full size by the `overlay` action: `view` is the layout it opens in, Grid by
   * default, and any other option of the card may be set here for it (`config/overlay.ts`).
   */
  overlay?: OverlayConfig;

  /**
   * Home Assistant to-do lists shown beside the calendars, in order: an entity id, or an entry
   * naming one. As written; every reader takes the lists from `TodoSetup`
   * (`config/todo-config.ts`) or, in full, from `todos/config.ts`, never from here.
   */
  todo_lists?: Array<string | TodoListEntry> | null;
  /** Card-wide to-do options; does nothing on a card without a to-do list. */
  todos?: TodosConfig | null;

  /**
   * The card's profiles (`config_version: 7`): each person, place or thing its calendars and to-do
   * lists sit under, in order, with its name, color, avatar, lane and chip (`config/profiles.ts`).
   * As written; an older card reads through `config/migrate.ts` first, so this is always the
   * shape the card reads. `entities` and `todo_lists` are then the flattened children.
   */
  profiles?: ProfileConfig[] | null;
  /**
   * v7.2's flat identities, as an older card wrote them: read by `config/migrate.ts` alone, into
   * `profiles`, and by the editor's legacy People section until it is rebuilt on them.
   */
  identities?: IdentityConfig[] | null;
  /**
   * The profiles as the card reads them, and what each list takes from its profile: stamped by
   * `applyProfiles` in `config/config.ts` on every card that has one, read by `todos.js` as well.
   */
  readonly _profiles?: ProfileProjection;

  // Cache and refresh settings
  refresh_interval: number;
  refresh_on_navigate: boolean;

  // List view
  list?: ListBlock & SummaryBlock;

  // Column view
  column?: ColumnOverrides;

  // Grid view
  time_grid?: TimeGridOverrides;

  // Month view
  month?: MonthOverrides;
}

/** The views v7 had a block for: `list`, `column`, `time_grid` and `month`. */
export type BlockView = 'list' | 'column' | 'grid' | 'month';

/**
 * Views the card can render. Year came with v8's configuration and is read from it as written
 * (`config/v8/runtime.ts` › `yearOptions`), so it has no block among the others and no name in v7's.
 */
export type EffectiveView = BlockView | 'year';

/**
 * What the view switcher offers on a card with to-do lists: the layouts, and the To-dos view as a
 * sibling of them, never a fifth layout, so nothing keyed by `EffectiveView` can see it.
 */
export type SwitcherEntry = EffectiveView | 'todos';

/**
 * The `overlay:` block: any option of the card, for the card the `overlay` action opens, which
 * takes them over the card's own. Its size is the overlay's, so the height options do nothing here,
 * and `size` says how large the overlay is drawn (`config/overlay.ts` › `overlaySize`).
 */
export type OverlayConfig = Partial<Omit<Config, 'overlay'>> & { size?: OverlaySize };

/** How large the overlay is drawn: a panel over the dimmed dashboard, or the whole screen. */
export type OverlaySize = 'panel' | 'screen';

/** How finely the grid rules its time axis. */
export type TimeGridSlotMinutes = 15 | 20 | 30 | 60;

/** How often the grid labels its time axis, in minutes. */
export type TimeGridAxisLabelMinutes = 30 | 60 | 120 | 180;

/** How the grid draws events that overlap in time. */
export type TimeGridOverlapLayout = 'cascade' | 'columns';

/**
 * Which class of event a calendar contributes.
 *
 * Named for the axis rather than for one class, so a second axis can land beside it
 * symmetrically. It says nothing about how long an event lasts: a 23:30–00:30 dinner is
 * `timed` however many dates it touches.
 *
 * `timed` and `all_day` are exact complements over the same calendar, so listing one
 * entity twice — once each way — partitions it without overlap, which is what styling
 * the two classes differently requires.
 */
export type EventType = 'all' | 'timed' | 'all_day';

/**
 * Which end of a list card comes first.
 *
 * `latest_first` is the `earliest_first` list read from the bottom up, ties included, and
 * every list limit then keeps from the top: the event limit keeps the most recent events,
 * for a calendar used as a log. It reverses the order only; the dates the card covers stay
 * those `start_date` and `days_to_show` name. Column and grid view keep earliest first.
 */
export type EventOrder = 'earliest_first' | 'latest_first';

/**
 * Which days of the week a calendar's events are allowed to land on.
 *
 * A **display-date** axis, not an event-property one. `event_type` above asks what an
 * event *is*; this asks where a row *lands*, which is why it is resolved after multi-day
 * splitting and after the window clamp rather than from the event's own start date. A
 * three-week holiday already in progress shows on the window's first day whatever weekday
 * that is, so reading the start date would answer about a day the card is not drawing.
 *
 * Which days are the weekend follows the country set in Home Assistant, or its language
 * when no country is set. `isWeekendDate` in `utils/week.ts` is the single definition,
 * shared with the weekend day-header colors, grid's weekend shading and the to-do date
 * menu's This Weekend so they cannot disagree.
 *
 * 🚨 There is deliberately no `all` member, unlike `EventType`. This option is
 * per-calendar only, so it has no card-level value to override and an explicit `all` would
 * mean exactly what the absent key already means — two dropdown entries with one behavior
 * and, inevitably, one label between them. Absent is the unfiltered state; the editor
 * spells that `inherit`, the way it spells `show_week_numbers`' absent value `none`.
 */
export type DaysOfWeekFilter = 'weekdays' | 'weekends';

/**
 * Which field `blocklist` and `allowlist` match against.
 *
 * An **out-of-band mode flag**, deliberately, rather than a widening of the pattern
 * grammar. `blocklist` and `allowlist` are documented as arbitrary RegExp and are passed
 * to `new RegExp()` unnormalized, so no character and no token is free to be given a
 * second meaning: a field prefix like `location:standup` collides with the perfectly legal
 * pattern for a title containing that literal text, and a sentinel value collides in the
 * same way. A separate key cannot collide with any pattern at all.
 *
 * 🚨 `title` *is* a member here, unlike `DaysOfWeekFilter`'s missing `all` — and for the
 * reason stated there rather than against it. That warning is about two dropdown entries
 * sharing one behavior; the absent state here is not an unfiltered state but a named field
 * a user may legitimately want to write, so `title` is the *one* entry standing for it and
 * stores nothing. Three members, three editor entries, three behaviors, one-to-one. See
 * `ENTITY_TRISTATE_DEFAULT` in `rendering/editor/schemas/entity.ts`.
 */
export type FilterField = 'title' | 'location' | 'description';

/**
 * How `blocklist` and `allowlist` match the field `filter_field` names: anywhere in it, as whole
 * words, or as whole words at its start (`utils/word-match.ts` holds the rule).
 *
 * Out of band for `filter_field`'s reason: a word boundary written into the pattern itself would
 * take a token the RegExp grammar already gives a meaning to. `anywhere` stands for the absent
 * state and stores nothing, as `title` does there, so every card that sets nothing matches as it
 * always has.
 */
export type FilterMatch = 'anywhere' | 'whole_words' | 'start';

/**
 * Which field `replace_pattern` and `replace_with` rewrite.
 *
 * The same three fields {@link FilterField} names, and deliberately the same spelling —
 * one vocabulary for "which part of an event", whether the card is deciding what to keep
 * or what to draw. It is a separate type rather than an alias so the two can diverge if
 * one ever grows a field the other cannot serve.
 *
 * `title` stands for the absent state here for exactly {@link FilterField}'s reason, and
 * stores nothing. See `ENTITY_TRISTATE_DEFAULT` in `rendering/editor/schemas/entity.ts`.
 */
export type ReplaceField = 'title' | 'location' | 'description';

/**
 * Which field `year_pattern` reads a birth or start year from.
 *
 * Deliberately two fields rather than three: no calendar provider stores a birth year in an
 * event's location, and keeping `location` out of the union keeps the editor dropdown
 * focused on the two places providers actually put one.
 *
 * `description` stands for the absent state here and stores nothing. See
 * `ENTITY_TRISTATE_DEFAULT` in `rendering/editor/schemas/entity.ts`.
 */
export type YearField = 'description' | 'title';

/** What column view does when even its narrowest permitted layout will not fit. */
export type ColumnMinDaysFallback = 'list' | 'cramp';

/**
 * What list view does once its lanes no longer fit side by side at `min_lane_width`: scroll them
 * sideways under the pinned dates, or draw the plain list without lanes.
 */
export type LanesFallback = 'scroll' | 'list';

/**
 * Whether what a view shows goes on past its days, weeks or year as it is scrolled: `auto` wherever
 * the view can and has a height to do it in, `off` never (`ViewConfig.scrollsOn`).
 */
export type Scrolling = 'auto' | 'off';

/** Whether a card with to-do lists draws the day line: `auto` where a list shows on days. */
export type DayLine = 'auto' | boolean;

/**
 * Per-view configuration overrides applied when the card renders in column view.
 *
 * Overrides are presence-based. Fetch-time options are excluded because switching views
 * must not trigger Home Assistant API requests. `days_to_show` is the one key that decides
 * what is loaded and may still differ: the card loads the longest count among the views it
 * can show (`loadedDaysToShow`), so each view draws a prefix of one shared load.
 *
 * @see resolveViewOption in `src/config/view.ts`
 */
/**
 * Options any multi-day view may override for itself.
 *
 * These are the content and appearance keys whose right value depends on how much room
 * a day gets, not on which axis the days run along — so a column and a grid column want
 * the same freedom to differ from the list. Every key here has a top-level counterpart
 * and is read with `resolveViewOption`.
 *
 * Shared rather than duplicated per view: a second copy is a second thing to forget,
 * and the failure is silent — an override the editor offers, validates and stores, and
 * that the renderer then replaces with the top-level default.
 */
export interface SharedViewOverrides {
  // How many days the view draws. Loaded once, as the longest of the views the card can show.
  days_to_show?: number;

  // Day grouping and empty days
  show_empty_days?: boolean;
  show_empty_today?: boolean;
  empty_day_text?: string;
  empty_day_color?: string;
  split_multiday_events?: boolean;

  // Render-side filters; they do not refetch on width transitions.
  show_past_events?: boolean;
  filter_duplicates?: boolean | 'ignore_location' | 'merge_locations';
  duplicate_accent_color?: string;

  // A fixed place in every day for each lane: a column in list view, a row in column view, a
  // slice of the hours in grid view. Month view ignores it.
  lanes?: boolean;

  // The day line through a List or Columns day's items, on a card with to-do lists. Grid and
  // Month ignore it.
  day_line?: DayLine;

  // Layout and spacing
  vertical_line_width?: string;
  event_spacing?: string;
  event_gap?: string;
  day_spacing?: string;
  additional_card_spacing?: string;
  height?: string;
  max_height?: string;
  card_height?: string;
  card_max_height?: string;

  // Today indicator
  today_indicator?: string | boolean;
  today_indicator_size?: string;
  today_indicator_color?: string;

  // Date column
  weekday_font_size?: string;
  day_font_size?: string;
  show_month?: boolean;
  month_font_size?: string;
  today_date_scale?: number;
  today_date_font_weight?: string | number;
  past_date_scale?: number;
  past_date_font_weight?: string | number;
  past_date_opacity?: number;

  // Event column
  event_background_opacity?: number;
  past_event_opacity?: number;
  event_color?: string;
  event_font_size?: string;
  show_countdown?: boolean | 'once_per_day';
  show_countdown_allday?: boolean;
  countdown_exact_days?: boolean;
  countdown_max_days?: number;
  show_time_left?: boolean;
  show_progress_bar?: boolean;
  show_now_indicator?: boolean;
  now_color?: string;
  progress_bar_color?: string;
  progress_bar_height?: string;
  progress_bar_width?: string;
  event_icon_vertical_alignment?: string;
  show_time?: boolean;
  show_labels?: boolean;
  time_position?: 'below' | 'title';
  show_single_allday_time?: boolean;
  show_multiday_allday_time?: boolean;
  allday_badge?: boolean | string;
  allday_badge_style?: string;
  allday_badge_color?: string;
  time_two_digit_hours?: boolean;
  show_end_time?: boolean;
  show_duration?: boolean;
  time_color?: string;
  time_font_size?: string;
  time_icon_size?: string;
  time_max_lines?: number;
  show_location?: boolean;
  show_location_allday?: boolean;
  remove_location_country?: boolean | string;
  location_color?: string;
  location_font_size?: string;
  location_icon_size?: string;
  location_max_lines?: number;
  show_description?: boolean;
  show_description_allday?: boolean;
  title_max_lines?: number;
  scroll_long_titles?: boolean;
  description_max_lines?: number;
  description_color?: string;
  description_font_size?: string;
  description_icon_size?: string;
  show_week_numbers?: null | 'iso' | 'simple';
  show_current_week_number?: boolean;
  week_number_font_size?: string;
  week_number_color?: string;
  week_number_background_color?: string;

  // Separators between days. The meaning stays the same; only the axis changes.
  day_separator_width?: string;
  day_separator_color?: string;
  week_separator_width?: string;
  week_separator_color?: string;
  month_separator_width?: string;
  month_separator_color?: string;
  lane_separator_width?: string;
  lane_separator_color?: string;

  /**
   * How this layout draws the forecast of `weather_entity`; without it, the layout draws none.
   * Read by `resolveViewWeather`, never hoisted as the other keys are, and ignored while the
   * top-level `weather` names an entity.
   */
  weather?: WeatherPresentationConfig;
}

/**
 * The `list:` block — every shared override, plus list's own presentation keys.
 *
 * v7's List has no key of its own without a top-level counterpart, so unlike the other two
 * views it declares no view-only members: everything here is an override of a card-level
 * key. v8's own is {@link ListBlock}'s. The rest below are list-only in `VIEW_SCOPE`, which is why no other view can
 * override them and why they never entered the shared set.
 */
export interface ListOverrides extends SharedViewOverrides {
  // Compact mode. Nothing outside list view reads these.
  compact_days_to_show?: number;
  compact_events_to_show?: number;
  compact_events_complete_days?: boolean;
  compact_card_height?: string;
  compact_card_max_height?: string;

  // Order and offset. Read at render, after every filter and before the card's limits.
  event_order?: EventOrder;
  skip_first_events?: number;

  /** Whether the days go on past `days_to_show`. Month has it too, and Grid's hours go by it. */
  scroll?: Scrolling;

  // List-row layout.
  date_vertical_alignment?: string;
  today_indicator_position?: string;

  // In Columns and Grid a month rule is a vertical line in a narrow gutter, with no room for
  // words, and the Month layout draws no month separator at all.
  month_separator_label?: boolean;
  month_separator_label_color?: string;
  month_separator_label_font_size?: string;

  // Lanes side by side: how narrow one may be, and what the list does once they no longer fit.
  min_lane_width?: number;
  lanes_fallback?: LanesFallback;
}

/** What every mode of Agenda reads and only v8's `agenda` writes. */
export interface AgendaOverrides {
  /** Whether each week has its dates over its first day, on the week's line where one is drawn. */
  week_separator_label?: boolean;
  /** The color behind a weekend day's date, as a CSS color; none while unset. */
  weekend_background_color?: string;
}

/** How Day Cards arrange their days: in one row, or in two where one has no room for them. */
export type DayCardsArrange = 'strip' | 'two_rows';

/**
 * List's block as the views read it: its overrides, and the options only v8's `agenda.column_list`
 * writes, which `config/v8/runtime.ts` hands over in it.
 */
export interface ListBlock extends ListOverrides, AgendaOverrides {
  /** How wide each of Column List's columns is. */
  column_width?: string | number;
}

/** How many lines a day of Agenda's Summary takes at most; 0 for as many as it needs. */
export type SummaryLines = 0 | 1 | 2 | 3;

/**
 * What `config/v8/runtime.ts` hands List in its block beside that, where Agenda is drawn as its
 * Summary or its Column List: which it is, and `agenda.summary`'s own options. No card in an older shape
 * writes them.
 */
export interface SummaryBlock {
  mode?: 'summary' | 'column_list';
  /** Whether nobody wrote a width for the line beside a month's name (`ViewConfig.hasQuietMonths`). */
  quiet_months?: true;
  lines?: SummaryLines;
}

/**
 * The `column:` block — every shared override, plus column's own layout keys.
 */
export interface ColumnOverrides extends SharedViewOverrides, AgendaOverrides {
  // Column-only layout. These have no top-level counterpart and are read with
  // `resolveColumnOption`, not `resolveViewOption`.
  day_header_gap?: string;
  day_header_separator_width?: string;
  day_header_separator_color?: string;

  // Column density
  min_day_width?: number;

  /**
   * Fewest day columns the card may reduce to when the width will not carry
   * `days_to_show` of them.
   *
   * Defaults dynamically, to two on a card that pages and to `days_to_show` elsewhere, so
   * `resolveMinDaysToShow` owns it.
   */
  min_days_to_show?: number;

  /** What the card does once even `min_days_to_show` columns will not fit. */
  min_days_fallback?: ColumnMinDaysFallback;

  /** Whether days too many for one row take a second, on a card that grows (v8 alone). */
  arrange?: DayCardsArrange;
}

/**
 * The `time_grid:` block — every shared override, plus the time axis's own keys.
 *
 * The grid-only keys below describe the *axis*: which slice of the day it draws, how
 * finely it is ruled, and how tall an hour is. They have no top-level counterpart and
 * are read with `resolveTimeGridOption`, not `resolveViewOption`.
 */
export interface TimeGridOverrides extends SharedViewOverrides {
  // Shared day-header layout. These have no top-level counterpart and are read with
  // `resolveTimeGridOption`, not `resolveViewOption`.
  //
  // 🚨 `day_header_separator_*` draws a different thing here than it does in column view,
  // and its grid default differs to match. In column it is a per-day rule inside each
  // day's own header. In grid it is the ONE unbroken rule between the date row and the
  // all-day band, spanning the day tracks — the boundary the grid's frame already drew,
  // so this is the option that draws it rather than a second rule beside it.
  day_header_gap?: string;
  day_header_separator_width?: string;
  day_header_separator_color?: string;

  /**
   * Minimum width of one day column before the grid sheds a day.
   *
   * Grid columns carry timed blocks against a shared axis rather than a full text list, so
   * their default can be narrower than column view's.
   */
  min_day_width?: number;

  /**
   * Fewest day columns the grid may reduce to when the width will not carry
   * `days_to_show` of them.
   *
   * Defaults to one rather than `days_to_show`: a one-column grid is a useful day view
   * with a now line, not a failed column layout.
   */
  min_days_to_show?: number;

  /** What the grid does once even `min_days_to_show` columns will not fit. */
  min_days_fallback?: ColumnMinDaysFallback;

  /** Whether the hours go on past `start_time` and `end_time` as they are scrolled. */
  scroll?: Scrolling;

  /**
   * First and last moment the axis draws, or on a wide card shows before anyone scrolls it, as
   * `HH:mm`. `end_time` also accepts `24:00`.
   *
   * Strings rather than integer hours because minute precision costs nothing here and a
   * band starting at `06:30` is a real thing to want. A bad value resets **both**, so a
   * half-honored band cannot masquerade as one the user asked for.
   */
  start_time?: string;

  /** @see start_time */
  end_time?: string;

  /**
   * When Grid starts with the next day instead of today: `midnight`, `end_time` for the end of the
   * hours shown, or a time as `HH:mm`. Read through `nextDayMinute`.
   */
  next_day_at?: string;

  /** Spacing of the axis rules. Density only — it does not change the scale. */
  slot_minutes?: TimeGridSlotMinutes;

  /**
   * Spacing of the axis labels, in minutes. Independent of `slot_minutes`.
   *
   * Labels are phased from midnight rather than from the band's start, so the set is the
   * one a clock would name — `8, 10, 12` at two-hourly, whatever hour the band opens on.
   * Anchoring on the band instead would relabel today's cards: a band opening at `06:30`
   * would read `6:30, 7:30, 8:30` at the shipped hourly cadence, and every label would
   * name a position the ruling does not draw, because both rule gradients tile from
   * midnight too.
   *
   * Below the hour every label carries minutes, so a half-hourly axis reads
   * `12:00, 12:30, 13:00` rather than mixing bare hours with half hours. That widens the
   * `max-content` gutter, which is expected.
   */
  axis_label_minutes?: TimeGridAxisLabelMinutes;

  /**
   * Background tint for a weekend day column, as a CSS color.
   *
   * Grid-only, and deliberately not a shared option with a per-view default. Every grid
   * column stands the full height of the band and the axis, so the tint is one clean
   * stripe down the week; a column-view column is only as tall as that day's events, so
   * the same tint ends at a different height on every day and reads as a rendering fault
   * rather than as shading. An option that is inert in two of three views is the shape
   * `view.ts` warns about — accepted, validated, stored, and then ignored — so this lives
   * in the block that owns it, where writing it at the top level earns a warning naming
   * where it belongs.
   *
   * Which days count as the weekend comes from the country set in Home Assistant, or its
   * language when no country is set; see {@link FormatUtils.isWeekendDate}.
   */
  weekend_background_color?: string;

  /**
   * Background tint for today's column, as a CSS color.
   *
   * Grid-only for the same reason as `weekend_background_color`, and drawn the same way,
   * from just under the date row. Off by default, unlike the weekend tint: its default is
   * `transparent`, so no card changes until a color is set. Where today is a weekend day,
   * this tint replaces the weekend one rather than stacking on it.
   */
  today_background_color?: string;

  /**
   * Height of one hour of the axis, as a CSS length.
   *
   * Sets the grid's *intrinsic* height only. Under a fixed `height` the card's own
   * height wins and the axis compresses to fit, which costs no arithmetic because every
   * event is positioned as a percentage of the band rather than in pixels.
   */
  hour_height?: string;

  /** Draw a line across today's column at the current time, in `now_color`. */
  show_now_line?: boolean;

  /**
   * Most events drawn side by side before the rest collapse into one "+N" block.
   *
   * A cap rather than unbounded lanes, because a busy morning otherwise renders as a row
   * of unreadable slivers. Nothing is ever hidden silently: at a cap of 1 the overflow
   * block still says how many events it stands for.
   */
  max_simultaneous_events?: number;

  /**
   * How events that overlap in time are drawn.
   *
   * `cascade` draws a later event over a longer one it starts well inside, indented so
   * the longer one's edge stays visible — the way macOS and Google Calendar draw a day —
   * and splits the width only between events that start close together. `columns` always
   * splits the width, so every overlap reads as parallel lanes, the way Outlook draws it.
   */
  overlap_layout?: TimeGridOverlapLayout;

  /**
   * Whether each lane is named under its day's date: `auto`, by its profile's avatar and its name,
   * the avatar alone where fewer than three letters would fit, or `never`.
   */
  lane_headers?: 'auto' | 'never';

  /** Rows the band may grow to before the remaining banners are dropped. */
  allday_band_max_rows?: number;

  /**
   * Whether a timed event a full day or longer is drawn as a banner in the all-day band.
   * The one grid override with a top-level counterpart that column view has no use for, which
   * is why `TIME_GRID_OVERRIDE_KEYS` spreads column's list rather than aliasing it.
   */
  multiday_banners?: boolean;

  /** Grid's `min_lane_width`: Grid has a default of its own, 56px, and ignores the card's. */
  min_lane_width?: number;

  /**
   * The horizontal rules across the time body, as a CSS length and a CSS color.
   *
   * Grid-only, and deliberately not `day_separator_*`. Those have meant one thing since
   * the card shipped — the rule *between two days* — and the grid drove three visually
   * distinct rules from them, which made the three impossible to configure apart and
   * silently redefined a long-standing option for one view.
   *
   * Named for the hour rather than for the slot because the labeled rules are the hours,
   * and because it reads beside `hour_height`: one says how tall an hour is, the other how
   * its boundary is drawn. A finer `slot_minutes` subdivides the same ruling and its rules
   * are painted in this same ink, one step lighter where they are not also an hour.
   */
  hour_line_width?: string;

  /** @see hour_line_width */
  hour_line_color?: string;

  /**
   * The heavier rule under the all-day band, as a CSS length and a CSS color.
   *
   * Its own option rather than a multiple of anything else. It used to be
   * `scaleLength(day_separator_width, 2)`, which held the macOS Calendar proportion at any
   * width — but only while one option drove every rule in the grid. Once the families are
   * separable, a derivation across two of them is a coupling the user cannot see: widening
   * the vertical day rules would silently thicken a horizontal one they never touched.
   *
   * `allday_band_` rather than `band_`, following `allday_band_max_rows`, which already
   * names this band in the config.
   */
  allday_band_line_width?: string;

  /** @see allday_band_line_width */
  allday_band_line_color?: string;

  /** Width of the hour-label gutter, as a CSS length. */
  axis_width?: string;

  /** Label the axis with its hours. */
  show_axis_labels?: boolean;
}

/**
 * The shared options a month draws nothing for, in its grid, its narrow form or its day list:
 * it sizes its whole card with its own heights; it always shows its six weeks whatever their
 * events, never cuts a list short and splits every multi-day event across its days; it rules its
 * days itself and lists one day at a time, so it has no space or rule between days, weeks or
 * months; it sets its dates at one scale on every day, with today's indicator only as the tile,
 * and its week numbers as plain text; its day list puts each row's time beside its title; it
 * draws no clock beside a time; a day a few lines tall has no room to divide among lanes; and it
 * draws no day line through a day's items. With them, the ones it keeps at their shipped values ({@link MonthPinnedKeys}).
 */
export type MonthIgnoredSharedKeys =
  | 'height'
  | 'max_height'
  | 'days_to_show'
  | 'show_empty_days'
  | 'show_empty_today'
  | 'empty_day_text'
  | 'empty_day_color'
  | 'split_multiday_events'
  | 'show_multiday_allday_time'
  | 'day_spacing'
  | 'day_separator_width'
  | 'day_separator_color'
  | 'week_separator_width'
  | 'week_separator_color'
  | 'month_separator_width'
  | 'month_separator_color'
  | 'lane_separator_width'
  | 'lane_separator_color'
  | 'week_number_background_color'
  | 'today_date_scale'
  | 'past_date_scale'
  | 'today_indicator_size'
  | 'time_position'
  | 'time_icon_size'
  | 'lanes'
  | 'day_line'
  | MonthPinnedKeys;

/**
 * The shared options a month keeps at their shipped values, whatever the card, its `month:` block
 * or a calendar says: a day's list and the panel "+N more" opens draw an event's title, time,
 * location and forecast, and leave its description, countdown, progress bar and all-day badge to
 * the event's details, with every part on one line under a narrow month's weeks and in full in
 * the panel (`ViewConfig.MONTH_PINNED`).
 */
export type MonthPinnedKeys =
  | 'show_description'
  | 'show_description_allday'
  | 'description_font_size'
  | 'description_color'
  | 'description_icon_size'
  | 'description_max_lines'
  | 'show_countdown'
  | 'show_countdown_allday'
  | 'countdown_max_days'
  | 'countdown_exact_days'
  | 'show_time_left'
  | 'show_progress_bar'
  | 'progress_bar_color'
  | 'progress_bar_height'
  | 'progress_bar_width'
  | 'allday_badge'
  | 'allday_badge_style'
  | 'allday_badge_color'
  | 'title_max_lines'
  | 'time_max_lines'
  | 'location_max_lines'
  | 'event_icon_vertical_alignment';

/**
 * What a month opens in, as `month → mode` says it: `month`, Full Month, from the week of the 1st;
 * `week`, Weeks, from the week holding the start date; `day_list`, the small month and its days.
 */
export type MonthStart = 'month' | 'week' | 'day_list';

/**
 * The `month:` block — the shared options a month grid reads, plus its own height, width, tint
 * and cell font size keys.
 *
 * The month-only keys below have no top-level counterpart and are read with
 * `resolveMonthOption`, not `resolveViewOption`.
 */
export interface MonthOverrides extends Omit<SharedViewOverrides, MonthIgnoredSharedKeys> {
  /** Whether a timed event a full day or longer is drawn as a bar, as Grid's banners are. */
  multiday_banners?: boolean;

  /**
   * `card_height` for the narrow form, which takes `card_height` while this is unset; `auto` is
   * the month's own default, the same in both forms.
   */
  narrow_card_height?: string;

  /**
   * `card_max_height` for the narrow form, which takes `card_max_height` while this is unset.
   * Under it a narrow card whose height is `auto` grows with the day's list.
   */
  narrow_card_max_height?: string;

  /** Day-cell width in pixels below which the month draws its narrow form. */
  min_day_width?: number;

  /**
   * Which week the month's first row is: `month`, the week of the 1st of the month holding the
   * start date, or `week`, the week holding the start date itself, so the month shows the coming
   * weeks and pages by them rather than by calendar month. `day_list` is the small month and its
   * list at every width.
   */
  start?: MonthStart;

  /** The editor's: the modes viewers can pick (`month → modes`), which the card reads itself. */
  modes?: ReadonlyArray<string>;

  /** Whether Weeks and the Day List go on past the days in view. */
  scroll?: Scrolling;

  /** How many weeks the month draws under `start: week`, 1 to 6. */
  weeks?: number;

  /**
   * Background tint for a weekend day's cell, as a CSS color, in either form: the whole day under
   * its date and events, a neighboring month's day included.
   *
   * Grid's option under Grid's name and default, and like Grid's a block option rather than a
   * shared one: a month's cell is the same height whatever is in it, as a grid column is, and a
   * list's or a column's day is not. Which days count as the weekend comes from the country set in
   * Home Assistant, or its language when no country is set.
   */
  weekend_background_color?: string;

  /**
   * Background tint for today's cell, as a CSS color. Off by default, as Grid's is; on a weekend
   * day it replaces the weekend tint rather than stacking on it.
   */
  today_background_color?: string;

  /**
   * Font size of what the wide month draws in its days: a line's title and its calendar label, a
   * bar's title, and a day's "+N more". A day's list and the panel take `event_font_size`.
   */
  cell_event_font_size?: string;

  /**
   * Font size of a line's time, and a bar's times and length, in the wide month. A day's list and
   * the panel take `time_font_size`.
   */
  cell_time_font_size?: string;
}

/** Calendar entity configuration. */
export interface EntityConfig {
  entity: string;
  /**
   * The calendar's name wherever the card itself names it: the legend, the event popover,
   * the "Couldn't load" notice and the grid's screen-reader names. Unset, it is Home
   * Assistant's name for the calendar, and the entity id where Home Assistant has none.
   *
   * 🚨 It belongs to the calendar, not to this block. A calendar listed twice has one name,
   * the first non-blank one in the list (`calendarName` in `utils/calendar-names.ts`), and the
   * editor writes an edit to every block of the calendar. It never draws on an event row,
   * which is what `label` is for, and Home Assistant's own controls keep Home Assistant's name.
   */
  name?: string;
  /**
   * Whether the calendar filter lists this calendar, as a chip or as a row in its menu. Unset
   * is `true`. `false` leaves it out, and with it the only control that could hide its events,
   * so they always show, even where a device still remembers the calendar as hidden.
   *
   * 🚨 It belongs to the calendar, not to this block, as `name` does: a calendar listed twice is
   * one chip, so the first block that sets it decides (`configuredShowInLegend` in
   * `config/config.ts`), and the editor writes a change to every block of the calendar.
   */
  show_in_legend?: boolean;
  /**
   * Whether the calendar filter hides this calendar's events on a device that has chosen nothing
   * for the card yet: the filter's starting state, which anyone can change there. Unset is
   * `false`. It does nothing where the filter does not list the calendar (`show_in_legend:
   * false`, or no filter at all), since nothing could show its events again there.
   *
   * 🚨 It belongs to the calendar, not to this block, as `show_in_legend` does: the first block
   * that sets it decides (`configuredHiddenByDefault` in `config/config.ts`).
   */
  hidden_by_default?: boolean;
  /**
   * The lane this entry's events draw into while a layout draws lanes (`lanes`): entries with
   * the same value share one, so a person's calendars can keep one place, and two entries of one
   * calendar can take a lane each. Unset, the entry draws into its calendar's lane, named by the
   * entity id. Unlike `name`, it belongs to this entry, not to the calendar.
   */
  lane?: string;
  /**
   * v7.2's reference to an identity, as an older card wrote it. Read only by the editor's legacy
   * People section until it is rebuilt on profiles; the card reads it through
   * `config/migrate.ts`, and the projection never writes it.
   */
  belongs_to?: string;
  /**
   * Whether the profile's avatar leads this calendar's titles (`show_avatar`). Unset is on.
   */
  show_avatar?: boolean;
  /**
   * The profile the entry is under (`profiles:`): stamped by `config/profiles.ts` ›
   * `flattenProfiles`, never written. Every entry has one once the card reads it.
   */
  _ownerId?: string;
  /**
   * The entity whose Home Assistant color and icon a `home-assistant` color or label reads: the
   * profile's first source. Stamped with `_ownerId`.
   */
  _lookFrom?: string;
  /**
   * What is drawn before each event's title: text or an emoji, an icon, a picture's address,
   * a person's entity id or `home-assistant`, read by its shape (`Helpers.getLabelType`). A list
   * draws each of its parts in order, each read the same way, so a person's picture can carry an
   * icon beside it (`Helpers.labelParts`). A part written `{ tag: Work }` is a tag.
   */
  label?: WrittenLabel;
  /** Forces how `label` is read, every part of a list alike. */
  label_type?: LabelType;
  color?: string;
  accent_color?: string;
  label_icon_color?: string;
  /**
   * Height of a picture label, as a CSS length; a bare number is pixels. Unset, a picture is as
   * tall as the text beside it (`1em`). Icons, text and emoji keep the text's size. The wide
   * month's one-line entries keep their pictures at the size of their line.
   */
  label_image_size?: string;
  /**
   * How large this block's events draw their text, as a multiple of the card's: `0.75` draws
   * them at three quarters of every size the card would, `1.25` at a quarter more. Unset, or
   * anything that is not a number above 0, draws them as the card does.
   *
   * It multiplies the sizes of the text in an event and of the icons beside it, and nothing
   * else: an event's padding, its gaps and a grid block's height stay as they are. Read at
   * render time from the event's matched block, so a calendar listed twice can draw its two
   * blocks at two scales (`rendering/text-scale.ts`).
   */
  text_scale?: number;
  show_time?: boolean;
  show_location?: boolean;
  /**
   * Icon for this calendar's location row, replacing the default map marker.
   *
   * Per calendar only, and deliberately so: one icon for every location on the card would
   * be a *theming* choice, while this is a *semantic* one — it says this block's events are
   * Teams calls, or are at the office, and gives them the icon that says it. Nobody has
   * asked for the card-wide version.
   *
   * Set, it wins over the built-in Microsoft Teams detection, which doubles as that
   * feature's opt-out: `location_icon: mdi:map-marker-outline` restores the plain marker.
   */
  location_icon?: string;
  show_description?: boolean;
  /**
   * This block's countdown options, each over the card's and its view block's where set: a
   * calendar of bin days can count down while the rest of the card does not. Read at render time
   * from the event's matched block (`Presentation.countdownSettings`), by everything that draws a
   * countdown or schedules its repaint. Month draws none, whatever a calendar says.
   */
  show_countdown?: boolean | 'once_per_day';
  /** @see show_countdown */
  show_countdown_allday?: boolean;
  /** @see show_countdown */
  countdown_max_days?: number;
  /** @see show_countdown */
  countdown_exact_days?: boolean;
  /** This block's `show_time_left`, over the card's and its view block's where set. */
  show_time_left?: boolean;
  /**
   * `false` leaves the weather out beside this block's events: the list view's badge, the
   * weather row of column and grid view, and the grid's screen-reader name. Unset or `true`
   * follows the card, so the option can only take weather away; `weather.position` still
   * decides whether events get any.
   *
   * The day header's forecast is not this block's to hide: it describes the day for every
   * calendar on the card, on days with no events too. Read at render time from the event's
   * matched block (`eventWeatherContent` in `rendering/leaves.ts`), so a calendar listed twice
   * can keep it on one block, and the forecast subscriptions stay as `weather` asks.
   */
  show_weather?: boolean;
  compact_events_to_show?: number;
  blocklist?: string;
  allowlist?: string;
  /**
   * Which field `blocklist` and `allowlist` match against. Unset means `title`.
   *
   * Selects the field; it does not add one. Exactly one of the three is matched, so a
   * calendar filtering on `location` stops filtering on the title — list it twice to do
   * both.
   */
  filter_field?: FilterField;
  /**
   * How `blocklist` and `allowlist` match. Unset means anywhere, even inside a word.
   *
   * One mode for both lists, as `filter_field` is one field for both.
   */
  filter_match?: FilterMatch;
  /**
   * Which field {@link EntityConfig.replace_pattern} and {@link EntityConfig.replace_with}
   * rewrite. Unset means `title`.
   *
   * One field per block, like `filter_field` — and unlike that option, listing the calendar
   * twice does **not** buy a second field. Two filter blocks partition the calendar's
   * events between them; two transform blocks both match the same events and each pushes
   * its own copy, so the card draws the event twice. See the note on
   * {@link EntityConfig.replace_pattern}.
   */
  replace_field?: ReplaceField;
  /**
   * What to find in the field named by {@link EntityConfig.replace_field}.
   *
   * An arbitrary regular expression, compiled with `gi` — global, so every occurrence goes
   * rather than the first, and case-insensitive to agree with `blocklist`, `allowlist` and
   * `remove_location_country`, the card's three other user-supplied patterns. A pattern
   * that does not compile leaves the text untouched and warns once.
   *
   * 🚨 **A calendar can transform exactly one field, and cannot be listed twice to get a
   * second.** `processEvents` filters each block against the calendar's *full* event set,
   * so an event matching two blocks is pushed by both — filters escape this because
   * `blocklist`/`allowlist` partition, while two transforms overlap. `filter_duplicates`
   * makes it worse rather than better: the signature is built from the *raw* event, which
   * no display transform touches, so the two copies are always identical and
   * `deduplicateEvents` keeps the **first** block's — silently discarding the second
   * block's transform along with its duplicate row.
   */
  replace_pattern?: string;
  /**
   * What to put in place of {@link EntityConfig.replace_pattern}, or of the whole field
   * when no pattern is set.
   *
   * The two keys are independently optional, and the four combinations mean four different
   * things:
   *
   * | `replace_pattern` | `replace_with` | Result                     |
   * | ----------------- | -------------- | -------------------------- |
   * | set               | unset          | the match is **removed**    |
   * | set               | set            | the match is **replaced**   |
   * | unset             | set            | the **whole field** is replaced |
   * | unset             | unset          | nothing happens            |
   *
   * 🚨 That third row is not decoration, and it is the reason "delete" gets a row of its
   * own rather than being spelled `replace_with: ''`. `isSet` in
   * `rendering/editor/synthetic.ts` counts the empty string as unset and the write path
   * drops it, so the visual editor **cannot store one** — a plain find/replace pair would
   * put "strip this prefix", which is #153's own first example, out of reach of everyone
   * not hand-editing YAML.
   *
   * With a pattern, this is the replacement argument of `String.replace`, so `$1` and `$&`
   * carry their usual meaning and a literal `$` is written `$$`. Replacing the whole field
   * takes the text verbatim instead — there are no groups to reference.
   *
   * Applied to the **display copy** only, so it never reaches the cache, never compounds
   * across renders, and never changes which events the filters see. An empty field is left
   * empty rather than filled: this rewrites text an event carries, it does not give an
   * event a location it never had.
   */
  replace_with?: string;
  /**
   * Which field {@link EntityConfig.year_pattern} reads a birth or start year from:
   * `description` (default) or `title`.
   *
   * Has no effect without `year_pattern`. The built-in `YEAR=` marker always reads the
   * description regardless of this setting.
   */
  year_field?: YearField;
  /**
   * Regular expression with a capturing group around a four-digit birth or start year, for
   * read-only calendars whose events cannot carry a `YEAR=` marker.
   *
   * Compiled case-insensitively (`i`, without `g`). The first capturing group must hold
   * exactly four digits; a pattern with invalid syntax or no capturing group warns once and
   * is ignored. When set and matching, it takes precedence over `YEAR=`; when it does not
   * match, `YEAR=` remains as a fallback. Matched text is never stripped from the field
   * automatically — pair `year_field: title` with `replace_pattern` when the year should not
   * stay in the title beside the appended age.
   */
  year_pattern?: string;
  split_multiday_events?: boolean;
  /**
   * Whether this calendar's all-day events shade the days they cover in Month instead of taking a
   * line there, each with a line at the weeks' foot and its name.
   */
  day_tint?: boolean;
  /** This calendar's `multiday_banners`, over the card's. Grid view only. */
  multiday_banners?: boolean;
  event_type?: EventType;
  days_of_week?: DaysOfWeekFilter;
  /**
   * Clock time at which this calendar's all-day events start counting as past, `HH:MM`.
   *
   * An all-day event has no end *instant*, only an end date, so the `show_past_events` test
   * cannot be applied to it directly. It is therefore past at **midnight after its last
   * day**, and this option moves that instant earlier within the final day. Unset keeps
   * midnight. Read only while `show_past_events` is `false`; it decides *when* an all-day
   * event becomes past, not whether past events show.
   */
  allday_expires_at?: string;
  /**
   * The hours of the day this entry's timed events have to start in, as `HH:MM` or `HH:MM:SS`
   * (#346): at or after `starts_after`, before `starts_before`. Either alone runs to or from
   * midnight; with `starts_before` the earlier of the two, the hours run past midnight, as Home
   * Assistant's `time` condition reads `after` and `before`. `starts_before` also takes `24:00`,
   * and `00:00` there is the end of the day too. Unset, the entry keeps every timed event.
   *
   * An event is judged once, by the clock time its real start reads in the browser's zone, so a
   * multi-day event is kept or dropped on every day it covers. All-day events always pass; pair
   * with `event_type: timed` to drop them. A value that is not a time, the number an unquoted
   * `16:00` becomes in YAML among them, leaves the entry unnarrowed and is reported once.
   * Applied while events are processed (`events.ts` › `filterEventsForEntity`), in every layout,
   * in search, and before `filter_duplicates` picks a copy (`utils/start-window.ts`).
   */
  starts_after?: string;
  /** @see starts_after */
  starts_before?: string;
  /**
   * Home Assistant's visibility conditions for this entry, in the shapes its card-level
   * `visibility:` takes (`utils/visibility.ts`). The entry's events show only while every one
   * holds; a calendar every entry of which is hidden is treated as though it were not on the
   * card. Unset, the entry always shows. Not applied while the card is edited.
   *
   * Per entry rather than per calendar, as the filters are: a calendar listed twice can show one
   * entry and hide the other.
   */
  visibility?: VisibilityCondition[];
  /**
   * `true` keeps this entry's events private on the card: each shows when it is, in its
   * calendar's color, label and name, and nothing it says. Its title reads Private behind a lock,
   * and its location and description are not drawn; in the event popover, a field the event has
   * reads Private behind a lock too (`utils/private-events.ts`). Unset or `false`, the events
   * show as usual. It is the one option that keeps a field out of the popover: the entry's
   * `show_location: false` and `show_description: false` leave a field out of its rows only.
   *
   * Read at render time from the event's matched block, as the text replacement is, so a calendar
   * listed twice can keep one block private and not the other. A whole-field `replace_with` takes
   * the place of Private for its field, a location or description in the popover only; a
   * replacement with a pattern is not applied, since it would show the rest of the text. With
   * `filter_duplicates`, its copy of an event is never merged with one that is not private. The card neither changes nor deletes a private event
   * (`detailPermissions`), and search finds it only as it is drawn.
   *
   * The entry's filters still read the event's own words, since they decide which entry an event
   * belongs to rather than what it shows.
   */
  private?: boolean;
  /**
   * A label and a color for this entry's events by the words in their titles: the first rule
   * whose `words` the title holds gives the event its `label` and `color`, and what it leaves
   * unset stays the entry's. Style only: rules never show or hide an event, which stays the
   * filters' job. Applied while events are processed (`events.ts` › `entryForTitle`), as a copy
   * of this entry the event carries in `_matchedConfig`. A private entry's rules do nothing.
   */
  rules?: ReadonlyArray<TitleRule>;
  /**
   * The rule that gave an event its look, on the copy of the entry `entryForTitle` makes, never
   * written: its color is read at render time, over the entry's (`resolveAccentColor`).
   */
  _matchedRule?: TitleRule;
  /**
   * The entry a rule's copy was made from, never written (`events.ts` › `entryOf`). A property
   * rather than a side table, so the copies that spread an entry keep it.
   */
  _baseEntry?: EntityConfig;
}

/**
 * One of a calendar's `rules`: the words an event's title has to hold, and the look it gives the
 * event.
 */
export interface TitleRule {
  /**
   * What the title has to hold, as `allowlist` reads it: a regular expression, so `|` separates
   * alternatives, always case-insensitive.
   */
  readonly words: string;
  /** How `words` matches, as `filter_match` reads for `allowlist`. Unset is anywhere. */
  readonly match?: FilterMatch;
  /** The label the event takes in place of the calendar's, read by its shape. */
  readonly label?: WrittenLabel;
  /** The event's accent, over the calendar's and its profile's. */
  readonly color?: string;
}

/** Weather position-specific styling configuration. */
export interface WeatherPositionConfig {
  show_conditions?: boolean;
  show_high_temp?: boolean;
  show_low_temp?: boolean;
  show_temp?: boolean;
  show_uv_index?: boolean;
  uv_index_threshold?: number;
  daily_forecast_fallback?: boolean;
  /**
   * Lines the per-event weather row may occupy before it truncates. `0` is unlimited.
   *
   * Read for the **event** position only; the day-header row has a different width and
   * no nested max-lines option.
   */
  max_lines?: number;
  /**
   * List only, **event** position: the forecast on a line of its own under the time, as Columns
   * and Grid draw it, rather than at the end of the title's line.
   */
  own_line?: boolean;
  icon_size?: string;
  font_size?: string;
  color?: string;
}

/**
 * How the toolbar offers the calendar filter: a button opening a menu, or one chip per
 * calendar beside the month that falls back to the button where the chips do not all fit.
 */
export type ToolbarLegendMode = 'menu' | 'chips';

/**
 * How large the toolbar draws the controls in the month's row, the date navigation and the
 * calendar chips: `normal`, or `large`, nearly as large as the action row's buttons, for a touch
 * screen.
 */
export type ToolbarSize = 'normal' | 'large';

/**
 * The header toolbar, as written in the configuration: one switch for the bar, and one per
 * control in it.
 *
 * Every member is optional because a block is written partly — `toolbar: { show: true }` is
 * the whole of the common case — and `Partial<Config>` does not reach inside a nested block.
 * Read it through `resolveToolbar` in `config/config.ts`, which answers every member.
 */
export interface ToolbarConfig {
  /** Whether the toolbar is drawn at all. Off keeps the controls chosen below. */
  show?: boolean;
  /**
   * Previous, home and next at the end of the month heading's row; the month then opens a
   * date picker. Off leaves the month as plain text.
   */
  navigation?: boolean;
  /** The add-event button, at the start of the action row, after the filter. */
  add_event?: boolean;
  /** The layout switcher, in the middle of the action row. */
  view_switcher?: boolean;
  /**
   * The layouts the switcher offers, while it is on: every layout by default. The layout the card
   * opens in is always offered, and the switcher is drawn only where two or more are.
   */
  view_switcher_layouts?: EffectiveView[];
  /**
   * The mode button beside the date, whose menu holds how a layout is drawn, its days or weeks and
   * Grid's lanes: `auto`, with the view switcher and never without it, or on or off by itself.
   */
  mode_button?: boolean | 'auto';
  /**
   * A button that brings the card back to its configuration on this device: the days it opens
   * with, `view`, every calendar shown and a compact card collapsed. At the end of the action
   * row; hidden while there is nothing to undo, keeping its room.
   */
  reset?: boolean;
  /** A button that loads the events again now, last in the action row, after reset. */
  refresh?: boolean;
  /**
   * A button that searches the card's events a year back and a year ahead, last in the action
   * row, after refresh. Drawn only with the date navigation, since a picked result pages the card.
   */
  search?: boolean;
  /**
   * A button that opens the card full size in the overlay, as the `overlay` action does, last in
   * the action row, after search: where the overlay's own toolbar draws Close. Off by default.
   */
  overlay?: boolean;
  /**
   * The calendar filter, which hides or shows each calendar's events on this device: `menu`, a
   * button opening a checkbox per calendar; `chips`, a chip per calendar in the middle of the
   * heading row, or exactly the `menu` layout where they do not all fit; `false`, none.
   */
  legend?: false | ToolbarLegendMode;
  /**
   * How large the month's row draws the date navigation and the calendar chips: `normal`, or
   * `large`, 32px, spaced and with icons as the action row's buttons are. The action row is the
   * same size either way.
   */
  size?: ToolbarSize;
  /**
   * Buttons the configuration defines itself, drawn after add in the order written: each an icon
   * and an action, run as the card's own `tap_action` is. Where the action row runs out of room
   * they fold into its menu from the last, before add does.
   */
  buttons?: ToolbarButtonConfig[];
  /**
   * The sidebar button, first in the action row, on a card with a to-do list: drawn only where
   * the sidebar fits beside a calendar layout or the To-dos view's rail can show.
   */
  todos?: boolean;
}

/**
 * One `profiles:` entry as written (`config_version: 7`). Every member is read defensively, so a
 * member of the wrong type reads as unset (`config/profiles.ts` › `normalizeProfiles`).
 */
export interface ProfileConfig {
  /** `[a-z][a-z0-9_]*`, written once; derived where absent (`config/profiles.ts` › `profileIds`). */
  id?: unknown;
  name?: unknown;
  /** A `person.*` id: the profile's name and picture where it writes none. Never access. */
  person?: unknown;
  color?: unknown;
  /** A picture's address, `mdi:` icon, emoji, one or two letters, `person.*`, `home-assistant` or `none`. */
  avatar?: unknown;
  avatar_size?: unknown;
  /** Unset: its own; another profile's id: share it; other text: a shared name; `others`; `false`: none. */
  lane?: unknown;
  visibility?: unknown;
  show_in_legend?: unknown;
  hidden_by_default?: unknown;
  calendars?: unknown;
  todo_lists?: unknown;
}

/**
 * A calendar under a profile, as written beside the bare entity id. Every filter and display
 * option of a calendar entry keeps its name and meaning; three are spelled for the profile model:
 * `color` is the calendar's own accent (an entry's `accent_color`), `event_color` its title color
 * (an entry's `color`), and `show_avatar` whether the profile's avatar leads its titles.
 */
export type ProfileCalendarEntry = Omit<
  EntityConfig,
  | 'accent_color'
  | 'color'
  | 'lane'
  | 'show_in_legend'
  | 'hidden_by_default'
  | 'visibility'
  | '_ownerId'
  | '_lookFrom'
> & {
  /** The calendar's own color; unset, the profile's. */
  color?: string;
  /** The title color of its events. */
  event_color?: string;
};

/** A to-do list under a profile, as written beside the bare entity id. */
export interface ProfileListEntry {
  entity?: unknown;
  name?: unknown;
  /** The list's own color; unset, the profile's. */
  color?: unknown;
  /** The scale its to-dos are drawn at on calendar days; unset is 1. */
  text_scale?: unknown;
  show_avatar?: unknown;
  label?: unknown;
  label_type?: unknown;
  label_icon_color?: unknown;
  show_in_calendar?: unknown;
  hide_when_empty?: unknown;
}

/** One profile, normalized (`config/profiles.ts` › `normalizeProfiles`). */
export interface Profile {
  /** `[a-z][a-z0-9_]*`: as written, else derived (`profileIds`). Never shown. */
  readonly id: string;
  /** Whether `id` is written in the configuration, rather than derived. */
  readonly idWritten: boolean;
  /**
   * Its name as written; unset, its Home Assistant person's, else its first calendar's, else its
   * first list's, else its id read as words (`config/profiles.ts` › `profileName`).
   */
  readonly name?: string;
  /** A `person.*` id, whose name and picture it takes. */
  readonly person?: string;
  /**
   * Its color as written, a template or `home-assistant` included. The card's projection
   * (`Config._profiles`) fills an unwritten one with its Automatic color
   * (`config/profiles.ts` › `profileColors`), so every profile the card reads has one.
   */
  readonly color?: string;
  /** Its avatar as written; unset is Automatic (the person's picture, else initials). */
  readonly avatar?: string;
  readonly avatar_size?: string;
  /** Its lane as written: unset is its own, `false` none, text another profile's id, a name or `others`. */
  readonly lane?: string | false;
  readonly visibility?: VisibilityCondition[];
  readonly show_in_legend?: boolean;
  readonly hidden_by_default?: boolean;
  /** Its calendars' entity ids, in order, each once. */
  readonly calendars: ReadonlyArray<string>;
  /** Its lists' entity ids, in order; a list sits under one profile on a card. */
  readonly lists: ReadonlyArray<string>;
  /**
   * Full Size only (A5): the calendar its card reads its `home-assistant` color and icon from, where
   * `overlay.entities` names none of its calendars (`migrate.ts` › `overlayProfiles`). Never written.
   */
  readonly _source?: string;
}

/** What one to-do list takes from the profile it is under. */
export interface ProfileListLook {
  /** The profile's id. */
  readonly owner: string;
  /**
   * The list's look under it, shaped as the lists draw a look: `entity` is the profile's first
   * source, which `home-assistant` reads.
   */
  readonly look: LinkedCalendar;
}

/** The profiles as the card reads them (`Config._profiles`). */
export interface ProfileProjection {
  /** Every profile, normalized, in order. */
  readonly profiles: ReadonlyArray<Profile>;
  /** Each list under a profile, by entity id; every list is under one. */
  readonly lists: Readonly<Record<string, ProfileListLook>>;
  /**
   * Each profile's first source, by id: the calendar or list whose Home Assistant color and icon
   * `home-assistant` reads on it, calendars before lists. Absent for one with no source.
   */
  readonly firstSource: Readonly<Record<string, string>>;
  /**
   * The lanes that start in the one everybody without their own shares (`lane: others`), by key:
   * what `_shown.lanesShown` leaves out until the device has a choice. Absent where none does.
   */
  readonly others?: ReadonlyArray<string>;
}

//-----------------------------------------------------------------------------
// LEGACY: v7.2'S FLAT IDENTITIES, FOR THE EDITOR ONLY
//-----------------------------------------------------------------------------
// The card reads v7.2's `identities:` through `config/migrate.ts`; these are what the editor's
// People section (`rendering/editor/legacy-identities.ts`) still names until it is rebuilt on
// profiles, which removes them.

/** One `identities` entry as written (v7.2). */
export interface IdentityConfig {
  id?: unknown;
  kind?: unknown;
  name?: unknown;
  person?: unknown;
  color?: unknown;
  label?: unknown;
  label_type?: unknown;
  label_icon_color?: unknown;
  label_image_size?: unknown;
  show_in_legend?: unknown;
  hidden_by_default?: unknown;
}

/** What a v7.2 identity is: someone who can be given a to-do, or a space the household shares. */
export type IdentityKind = 'person' | 'shared';

/** One v7.2 identity, normalized. */
export interface Identity {
  readonly id: string;
  readonly kind: IdentityKind;
  readonly name?: string;
  readonly person?: string;
  readonly color?: string;
  readonly label?: WrittenLabel;
  readonly label_type?: LabelType;
  readonly label_icon_color?: string;
  readonly label_image_size?: string;
  readonly show_in_legend?: boolean;
  readonly hidden_by_default?: boolean;
}

/** What one to-do list took from the v7.2 identity it was under. */
export interface IdentityListLook {
  readonly owner: string;
  readonly look?: LinkedCalendar;
}

/** v7.2's identities as its card read them. */
export interface IdentityProjection {
  readonly identities: ReadonlyArray<Identity>;
  readonly entities: ReadonlyArray<EntityConfig>;
  readonly lists: Readonly<Record<string, IdentityListLook>>;
  readonly firstSource: Readonly<Record<string, string>>;
}

/** One `todo_lists` entry as written: the object form beside the bare entity id. */
export interface TodoListEntry {
  entity?: unknown;
  name?: unknown;
  color?: unknown;
  show_in_calendar?: unknown;
  hide_when_empty?: unknown;
  lane?: unknown;
  label?: unknown;
  label_type?: unknown;
  label_icon_color?: unknown;
  visibility?: unknown;
  text_scale?: unknown;
  show_avatar?: unknown;
  /** v7.1's link, read by `config/migrate.ts` and the editor's legacy reading only. */
  link_calendar?: unknown;
  /** v7.2's reference, read by `config/migrate.ts` and the editor's legacy reading only. */
  belongs_to?: unknown;
}

/**
 * What a list draws under its profile (`Config._profiles`): its color, label and scale, with the
 * entity whose Home Assistant color and icon `home-assistant` reads, so the full-size overlay's
 * card, which takes its lists from its opener, takes them with what they took there.
 */
export interface LinkedCalendar {
  /** The calendar's entity id. */
  readonly entity: string;
  readonly label?: WrittenLabel;
  readonly label_type?: LabelType;
  readonly label_icon_color?: string;
  /**
   * The accent its events draw in: its own `accent_color` as written, `home-assistant` included, or
   * `home-assistant` where it has none and the card's is that; absent otherwise.
   */
  readonly accent_color?: string;
  /** The opener's registry-color fallback while its accent template is unset. */
  readonly fallbackAccent?: 'home-assistant';
  /**
   * The entity whose Home Assistant color and icon `home-assistant` reads here, where it is not
   * `entity`.
   */
  readonly lookFrom?: string;
  /**
   * The scale the list's to-dos are drawn at on calendar days (`text_scale`), where it is a number
   * above 0 other than 1; absent otherwise (backlog item 680).
   */
  readonly text_scale?: number;
}

/** One to-do list, normalized (`todos/config.ts` › `normalizeTodoLists`). */
export interface TodoListConfig {
  /** A `todo.*` entity id. */
  entity: string;
  /** How the card names the list; Home Assistant's friendly name where absent. */
  name?: string;
  /** The list's ring and heading color; an automatic palette color where absent. */
  color?: string;
  /** Whether the list's dated to-dos appear on calendar days. */
  show_in_calendar: boolean;
  /**
   * Whether the list leaves every display while its loaded snapshot holds no open to-do (#1365):
   * the sidebar, the To-dos view, search and calendar days, its own lane among them. It stays in
   * the add form's list picker and in the filter. Absent, it shows empty as every list does.
   */
  hide_when_empty?: boolean;
  /**
   * The lane its to-dos are drawn in where a layout draws lanes: a lane's own name, as a calendar's
   * `lane` writes it, or a calendar's entity id, meaning the lane that calendar draws in. Absent,
   * or naming no lane, its to-dos run across them all.
   */
  lane?: string;
  /**
   * What is drawn in the list's dot's place and before its to-dos' titles, read as a calendar's
   * `label` is (`Helpers.getLabelType`): text or an emoji, an icon, a picture's address, a person's
   * entity id, or `home-assistant` for the icon Home Assistant holds for the list. A list draws
   * each of its parts in order. Absent, the list keeps its dot.
   */
  label?: WrittenLabel;
  /** Forces how `label` is read, every part alike, as a calendar's `label_type` does. */
  label_type?: LabelType;
  /** The color of an icon label, as a calendar's `label_icon_color`. */
  label_icon_color?: string;
  /**
   * Home Assistant's visibility conditions for the list, as a calendar entry's `visibility` takes
   * them (`utils/visibility.ts`), a condition naming no entity reading the list. The list shows only
   * while every one holds, and is hidden otherwise as though it were not on the card. They are its
   * profile's (`visibility` on the profile), which every child of it shares. Not applied while the
   * card is edited (backlog item 671).
   */
  visibility?: VisibilityCondition[];
  /**
   * The scale its to-dos are drawn at on calendar days, where it is a number above 0 other than 1;
   * absent otherwise.
   */
  text_scale?: number;
  /** Whether its profile's avatar leads its to-dos' titles; unset is on. */
  show_avatar?: boolean;
  /**
   * v7.1's link to a calendar, as an older card wrote it: read only by the editor until it is
   * rebuilt on profiles. The card reads it through `config/migrate.ts`; its lists never hold one.
   */
  link_calendar?: string;
  /** v7.2's reference to an identity, read as `link_calendar` is. */
  belongs_to?: string;
}

/** A to-do list as the card that holds it reads it: with what its profile gives it. */
export interface ResolvedTodoList extends TodoListConfig {
  /** What `link_calendar` resolved to, for the editor's legacy reading only. */
  readonly linked?: LinkedCalendar;
  /**
   * The look the list draws under its profile: its own color, else the profile's, its own label,
   * and its own text scale (`todos/config.ts` › `withProfileLooks`). Absent on a list no profile
   * of this card holds.
   */
  readonly look?: LinkedCalendar;
}

/** How the sidebar starts where it fits. */
export type TodoSidebarPolicy = 'auto' | 'open' | 'closed';

/** The mode the sidebar starts in. */
export type TodoSidebarMode = 'lists' | 'today';

/**
 * Where the To-dos view is offered: on the card, and full size with it, or only once the card
 * opens full size, so the card itself offers no To-dos.
 */
export type TodoViewPlace = 'card' | 'full_size';

/** Order of the open items on an individual to-do list page. */
export type TodoSortOrder = 'due_date' | 'custom' | 'alphabetical';

/**
 * How dense the sidebar and the To-dos view's list rail are (backlog item 605): `default`, or
 * `compact`, smaller text on tighter rows. Either opens its spacing up where there is room.
 */
export type TodoSidebarDensity = 'default' | 'compact';

/** The `todos:` members that style the sidebar and the rail, each unset unless the YAML sets it. */
export type TodoSidebarStyleKey =
  | 'sidebar_list_name_font_size'
  | 'sidebar_list_name_color'
  | 'sidebar_todo_font_size'
  | 'sidebar_todo_color'
  | 'sidebar_secondary_font_size'
  | 'sidebar_secondary_color'
  | 'sidebar_row_height';

/** The `todos:` block resolved; the styles and fixed width stay unset unless written. */
export type ResolvedTodosConfig = Readonly<
  Required<Omit<TodosConfig, TodoSidebarStyleKey | 'sidebar_width' | 'priority'>> &
    Pick<TodosConfig, TodoSidebarStyleKey | 'sidebar_width' | 'priority'>
>;

/** The `todos:` block. */
export interface TodosConfig {
  /** Whether completed to-dos stay on their day, dimmed. */
  show_completed?: boolean;
  /** Starting order of open items on each list's own page. */
  default_sort?: TodoSortOrder;
  /** Whether a to-do's notes show under its title in the To-dos view, up to eight lines. */
  show_notes?: boolean;
  /**
   * The fewest to-dos each list's card draws under the To-dos view's All, 1 to 10, before
   * "+N more"; one more where that is all the list holds, and more where the card's height leaves
   * room.
   */
  all_min_rows?: number;
  /** How the sidebar starts where it fits, the same with or without a toolbar. */
  sidebar?: TodoSidebarPolicy;
  /** The mode the sidebar starts in. */
  sidebar_mode?: TodoSidebarMode;
  /**
   * The fewest rows each list, or each of Today mode's sections, keeps in the sidebar before it
   * scrolls, 1 to 10.
   */
  sidebar_min_rows?: number;
  /**
   * Whether Lists mode draws the List Switcher over its lists: All, then an avatar per block, a
   * press on one showing that block alone, every to-do in it.
   */
  sidebar_list_switcher?: boolean;
  /** The sidebar and rail's default width in CSS pixels, or automatic if unset. */
  sidebar_width?: number;
  /** How dense the sidebar and the To-dos view's list rail are. */
  sidebar_density?: TodoSidebarDensity;
  /** A list's name in the sidebar and the rail, and Today mode's section headings: any length. */
  sidebar_list_name_font_size?: string;
  /** A list's name in the sidebar and the rail, in place of each list's own color. */
  sidebar_list_name_color?: string;
  /** A to-do's title in the sidebar, and its ring: any length. */
  sidebar_todo_font_size?: string;
  /** An open to-do's title in the sidebar. */
  sidebar_todo_color?: string;
  /** The sidebar's due words, Today's list line, counts and "+N more", and the rail's counts. */
  sidebar_secondary_font_size?: string;
  /** The same text's color; overdue words and counts keep the overdue ink. */
  sidebar_secondary_color?: string;
  /** A one-line row's height in the sidebar, which then stays as set: any length, 24px at least. */
  sidebar_row_height?: string;
  /** Whether a to-do can be renamed, dated, noted or moved. Narrows only. */
  allow_edit?: boolean;
  /** Whether a to-do can be deleted, a list cleared, or a to-do moved. Narrows only. */
  allow_delete?: boolean;
  /** Where the To-dos view is offered, on a card with a calendar. */
  view_in?: TodoViewPlace;
  /**
   * Whether to-dos in shared lists can be assigned to the card's people: on by itself once the
   * card has a person and a shared list that keeps notes; `false` turns it off.
   */
  assignees?: boolean;
  /**
   * Whether to-dos take a priority, low, medium or high, on every list that keeps notes: on by
   * itself wherever the card assigns to-dos (`assignees`); `true` or `false` sets it.
   */
  priority?: boolean;
}

/** One button the configuration adds to the toolbar. */
export interface ToolbarButtonConfig {
  /** An icon name, such as `mdi:arrow-left`; a button without one is not drawn. */
  icon?: string;
  /** Its name: the tooltip, the accessible name, and its row's words in a folded menu. */
  name?: string;
  /** The entity `toggle` and `more-info` act on; the card's first calendar without one. */
  entity?: string;
  /**
   * What a press does: one of the card's own actions or one of Home Assistant's. Without one,
   * or with `none`, the button is drawn and does nothing.
   */
  tap_action?: ActionConfig;
}

/**
 * Weather configuration: the top-level block as written before v6, and each view's weather
 * once resolved, with the entity it draws from.
 */
export interface WeatherConfig {
  entity?: string;
  position?: 'none' | 'date' | 'event' | 'both';
  date?: WeatherPositionConfig;
  event?: WeatherPositionConfig;
}

/** Where a layout draws the weather: nowhere, beside each day, beside each event, or both. */
export type WeatherPosition = NonNullable<WeatherConfig['position']>;

/** How one layout draws the weather: a layout block's `weather:`, which names no entity. */
export type WeatherPresentationConfig = Omit<WeatherConfig, 'entity'>;

/** Raw weather forecast data from Home Assistant. */
export interface WeatherForecast {
  datetime: string;
  condition: string;
  temperature: number;
  templow?: number;
  precipitation?: number;
  precipitation_probability?: number;
  wind_speed?: number;
  wind_bearing?: number;
  humidity?: number;
  uv_index?: number;
  /**
   * Whether the forecast period falls in daylight where the forecast is, as the integration
   * reports it.
   *
   * Home Assistant types this `bool | None` and requires it only on twice-daily forecasts;
   * some integrations set it on hourly ones too. The card reads it on hourly entries only,
   * to choose between the day and night icon — see `isNightForecast` in `utils/weather.ts`.
   */
  is_daytime?: boolean | null;
}

/** Processed weather data for use in templates. */
export interface WeatherData {
  icon: string;
  condition: string;
  temperature: string | number;
  templow?: string | number;
  uv_index?: number;
  datetime: string;
  hour?: number;
}

/** Weather forecasts organized by type and date/time. */
export interface WeatherForecasts {
  daily?: Record<string, WeatherData>;
  hourly?: Record<string, WeatherData>;
}

// -----------------------------------------------------------------------------
// CALENDAR DATA STRUCTURES
// -----------------------------------------------------------------------------

/** Calendar event data structure. */
export interface CalendarEventData {
  readonly start: { readonly dateTime?: string; readonly date?: string };
  readonly end: { readonly dateTime?: string; readonly date?: string };
  summary?: string;
  location?: string;
  description?: string;
  /** Identity Home Assistant needs to edit or delete the event; absent for many feeds. */
  uid?: string | null;
  recurrence_id?: string | null;
  rrule?: string | null;
  /** `confirmed` or `tentative` where the calendar says; Home Assistant's dialog marks the latter. */
  status?: string | null;
  _entityId?: string;
  _entityLabel?: WrittenLabel;
  /**
   * The event as Home Assistant returned it, stamped before any repair, splitting or text
   * replacement and carried through to the rendered row.
   *
   * The event-detail dialog is built from this rather than from the row, because the row's
   * title, location and description are display text: replaced, age-counted or blanked.
   * Handing those to Home Assistant's dialog would show them as the event's real fields,
   * and its Edit form would write them back into the calendar.
   */
  _source?: SourceEvent;
  _isEmptyDay?: boolean;
  /** Empty-day placeholder uses custom text; suppresses the checkmark prefix only. */
  _isCustomEmptyText?: boolean;
  /**
   * Set on every segment produced by splitting a multi-day event, so a row can
   * tell "one day of a longer event" from a standalone event.
   *
   * The date-window filter uses this to exclude segments beyond the window's end.
   */
  _isMultiDaySegment?: boolean;
  /** Original start of a split List/Column occurrence, preserving its anniversary year. */
  _sourceStart?: CalendarEventData['start'];
  /**
   * Original end of a split List/Column occurrence, the partner of `_sourceStart`.
   *
   * A day of a timed event split across several measures its progress bar over the whole
   * event, so each segment has to know where the event ends as well as where it began.
   */
  _sourceEnd?: CalendarEventData['end'];
  /**
   * Set on grid-owned timed segments that keep the original event's start time.
   *
   * Grid view splits timed multi-day events into per-day timed blocks instead of using the
   * list splitter. This marks the one block that may show the event's time: its whole span,
   * read from `_gridSource`, with the days to its end (`gridTimedEventContentParts`). The
   * other blocks start at midnight rather than at the event's start, and show title only.
   */
  _gridSegmentStartsEvent?: boolean;
  /**
   * Original interval shared by one event's daily Grid occurrences.
   * Keeps banner identity, true endpoints, expiry, and anniversary year across filtering.
   */
  _gridSource?: Pick<CalendarEventData, 'start' | 'end'>;
  /**
   * Set on every daily grid occurrence of a timed event that grid view draws as one banner in
   * its all-day band (`multiday_banners`), so the renderer routes it there rather than into the
   * hours. The occurrence keeps its timed shape; only where it is drawn changes.
   */
  _gridBanner?: boolean;
  /**
   * Set on every segment produced by splitting a **timed** multi-day event, recording the
   * class of the event the segment came from rather than the shape the segment now has.
   *
   * The two differ, and only for these: splitting rewrites the middle days of a timed
   * event as `start: { date }`, so they read as all-day to everything downstream. That is
   * right for layout — a middle day genuinely occupies the whole day and draws no time —
   * and wrong for `allday_expires_at`, which is a statement about all-day *events*. Without
   * this, a calendar set to retire bin collections at 10:00 also deleted the middle day of
   * a three-day conference while it was still running.
   *
   * `_isMultiDaySegment` cannot answer the question, because segments of a genuinely
   * all-day event carry it too and must keep expiring one day at a time.
   *
   * 🚨 Set on **all three** segment kinds so the name is literally true of anything
   * carrying it, but only the middle ones can ever be read: the first and last keep their
   * `dateTime`, so the expiry branch's `isAllDayEvent` test excludes them before this is
   * consulted. Removing it from those two therefore breaks no test — it records provenance
   * there, not behavior, and the alternative is a flag that lies about half its subjects.
   *
   * Carried into the display copies, whose all-day look has to follow the same rule where past
   * events are shown (`EventUtils.allDayOverAt`).
   */
  _splitFromTimedEvent?: boolean;
  /**
   * Set by a month's day model (`MonthDay.monthDayLists`) on an event a wide month draws as one
   * bar across its days: an all-day event, or a timed one it draws as a banner. The model splits
   * it as List does, and each day of it is then past only once the whole event is, read from
   * `_sourceEnd`, as a bar's days are, so a day's panel and the narrow day list hold what the
   * day's cell draws under `show_past_events: false`. Where past events are shown, a day drawn as
   * past stays its own but for its calendar's `allday_expires_at`, which counts on the event's
   * last day alone (`EventUtils.allDayOverAt`).
   */
  _pastAsWhole?: boolean;
  /**
   * When every copy `filter_duplicates` merges into this all-day event is over, set where they
   * differ: the row is over once the last of them is that holds on its last day
   * (`EventUtils.allDayOverAt`). Unlike `_mergedFrom` it is the same on each day of the event, a copy
   * that `days_of_week` leaves out there included, and a merge within one calendar listed twice sets
   * it too.
   */
  _expiresAt?: ReadonlyArray<CopyExpiry>;
  /**
   * Where the event came in the list Home Assistant sent, stamped by `processEvents`. Only for a
   * calendar listed more than once, `groupEventsByDay` puts that calendar's events back in this
   * order before sorting, so events sharing a start are drawn as the calendar listed once would
   * draw them, whichever entry kept them, and a card-wide event limit or Skip First Events keeps
   * the same events after Split This Calendar. A kept duplicate takes its calendar's earliest copy's
   * (`deduplicateEvents`).
   */
  _arrival?: number;
  /**
   * Which of its event's days a list or column row stands for, "Day 2 of 3", set by
   * `groupEventsByDay` on every day of a split event a day or more long, and, while
   * `show_progress_bar` is on, on an unsplit one's row too. Under the bar its presence is what
   * takes the row's progress bar away, so it is there on a row drawn under a date the event takes
   * up no time on as well, naming no day. See `resolveDayOfEvent`.
   */
  _dayOfEvent?: DayOfEvent;
  _matchedConfig?: EntityConfig;
  /**
   * Every calendar that contributed a copy of this event, in `entities` order, set only
   * when `filter_duplicates` collapsed copies from **two or more distinct calendars**.
   *
   * The stamp exists because the merge is otherwise lossless in one direction only: the
   * surviving row keeps the first-listed entry's styling, and every other calendar that
   * held the same event is discarded without trace. A row that belongs to two people can
   * then only say one of their names, which is less than leaving the duplicates visible
   * would have told the reader.
   *
   * 🚨 Gated on distinct **entity ids**, not on the number of blocks that matched. Two
   * blocks of one calendar are the documented keyword-icon mapping pattern, where
   * first-listed is *supposed* to win and a title matching both `swim` and `meeting` must
   * take one icon rather than both. Counting blocks would break that pattern outright.
   */
  _mergedFrom?: ReadonlyArray<MergedCalendar>;
  /**
   * The locations of every copy `filter_duplicates: merge_locations` collapsed into this row,
   * in the order of the entries that matched them, one per calendar and location, compared
   * trimmed. Set when they say more than the copy kept: two or more, or one it lacks. Unlike
   * `_mergedFrom`, a merge within one calendar sets it too.
   *
   * `location` stays the kept copy's own. The display copy draws the list in its place, each
   * location through its own calendar's options, a text two calendars draw alike once
   * (`mergedLocationText`), and carries the list on: the popover shows every location in it,
   * those a calendar leaves out of the rows included (`EventDetails.displayText`).
   */
  _mergedLocations?: ReadonlyArray<MergedLocation>;
  /**
   * Set on the copy of a row the search panel picked, while the card rings it
   * (`Search.ringIn`): every view's renderer binds its ring class from it, so the ring is drawn
   * by the template and no element comes or goes for it.
   */
  _searchRing?: boolean;
  /**
   * Set on a row whose title is the Private placeholder of a private entry
   * (`EntityConfig.private`), by `groupEventsByDay`: every renderer draws a lock before the title
   * from it (`PrivateLock.renderRowLock`). Not set where a whole-field `replace_with` names the
   * title instead.
   */
  _privateTitle?: boolean;
  /**
   * Set on a row whose event carries a birth or anniversary year (`utils/event-age.ts`), by
   * `groupEventsByDay`. Agenda's Summary tells a birthday by it.
   */
  _yearKnown?: boolean;
  /**
   * Set on a row that keeps its event's title to itself: a private event's, and one whose title the
   * card's text replacement replaces or removes whole. Nothing drawn may tell what the event is by
   * other means, its place among the day's events included.
   */
  _titleWithheld?: boolean;
  /** Set on what Agenda's Summary has on one day of several alone (`summary-days.ts` › `standOnce`). */
  _standsOnce?: StandsOnce;
}

/**
 * An event over several days that Agenda's Summary has once: on its first day in view as List does,
 * or on the next of its days with room for it.
 */
export interface StandsOnce {
  /** What tells it from the card's others, those alike in all but their order included. */
  readonly key: string;
  /** The later dates it may stand on, and how it is drawn there. */
  readonly days: ReadonlyArray<string>;
  later?: CalendarEventData;
  /**
   * Its row on its `first` day in view, or the same `away` from it, how it would read `later`, and
   * its row on the day it `came` to.
   */
  readonly at: 'first' | 'away' | 'later' | 'came';
}

/**
 * Where a row falls in a multi-day event: the `day`th of its `days` calendar days, counted from
 * 1, or `null` on a row drawn under a date the event takes up no time on.
 */
export interface DayOfEvent {
  day: number | null;
  days: number;
  /** What the row says of its event, where it is one day of a split one. */
  row?: DayRow;
}

/**
 * What one day of a split event a day or more long says of it (`stampDayRows` in `events.ts`).
 *
 * - `start`: List's row on the day the event begins. It reads as the event does unsplit.
 * - `running`: List's first row of an event that began before it. It names the event's end and
 *   the day, and keeps the event's other details.
 * - `later`: every other day in List, a short row: the title, and which day it is.
 * - `column`: a day in Columns, or in a list of one day of a month, which says which one it is where
 *   it would read "All day".
 */
export type DayRow = 'start' | 'running' | 'later' | 'column';

/**
 * The untouched fields of a fetched event that Home Assistant's event dialogs read.
 *
 * `end` is optional here although it is required on a row: an event Home Assistant
 * returned without one keeps it absent, so nothing downstream can mistake the instant
 * `keepWellFormedEvents` repairs it into for an end the calendar stores.
 */
export type SourceEvent = Pick<
  CalendarEventData,
  'start' | 'summary' | 'location' | 'description' | 'uid' | 'recurrence_id' | 'rrule' | 'status'
> & { readonly end?: CalendarEventData['end'] };

/**
 * One calendar that contributed a copy of a merged duplicate.
 *
 * Carries the block rather than only the id because the two answer different questions.
 * A label's *value* lives on the block, while the `home-assistant` sentinel resolves
 * against the calendar's own entity id — the same split `resolveEntityLabel` documents.
 */
export interface MergedCalendar {
  entityId: string;
  config?: EntityConfig;
  /**
   * This calendar's own copy of the event, the first it contributed, as processing left it: a
   * merged row's details open it on its own, to change or delete as its calendar allows (backlog
   * item 861). Unset on a location `MergedLocation` lists.
   */
  copy?: CalendarEventData;
}

/** When one copy of an all-day event is over, and the days its calendar entry draws it on. */
export interface CopyExpiry {
  /** Its `allday_expires_at`. */
  readonly time: string | undefined;
  /** The weekdays `days_of_week` leaves it, 0 for Sunday; undefined for every day. */
  readonly on?: ReadonlyArray<number>;
}

/**
 * One location `filter_duplicates: merge_locations` lists on a merged row: the text exactly as a
 * calendar delivered it, with that calendar and the block whose copy carried it first. That
 * block's `show_location` and location replacement decide how it is drawn, the replacement
 * against this text, as on a row of the calendar's own.
 */
export interface MergedLocation extends MergedCalendar {
  location: string;
}

/**
 * A label with everything `renderLabel` needs to draw it, resolved against Home Assistant.
 *
 * Each contributing calendar answers for itself, so the shape and the icon color travel
 * with the value instead of being read once from the row's own matched block.
 */
export interface ResolvedLabel {
  value: string;
  iconColor?: string;
  type?: LabelType;
  /** Text alternative when the label draws as a picture; see `resolveLabelAlt`. */
  alt?: string;
  /** The calendar whose entry wrote this label, which grid view names an icon or picture by. */
  entityId?: string;
  /** The person's entity id where this label is that person's picture. */
  person?: string;
}

/**
 * Result of a calendar fetch, including which entities failed.
 *
 * Per-entity fetch errors are tolerated, so `failedEntities` distinguishes an empty
 * calendar from a failed request.
 */
export interface EventFetchResult {
  events: CalendarEventData[];
  /** Entity IDs whose calendar could not be retrieved during this fetch. */
  failedEntities: string[];
  /**
   * When each calendar the result speaks for last loaded successfully, in epoch milliseconds:
   * each that answered, empty included, and each failing one the cache holds a last success of
   * (`CacheEntry.lastSuccess`), empty included. A failing calendar not named here is one the
   * result knows nothing of, so that `raw` holds none of its events does not mean it has none.
   */
  lastSuccess: Record<string, number>;
  /** When this payload was retrieved from Home Assistant, in epoch milliseconds. */
  fetchedAt: number;
  /** The write generation observed by this network request; absent for stored snapshots. */
  writeGeneration?: number;
  /** Calendars that answered this network request, including those that answered empty. */
  answeredCalendars?: string[];
  /**
   * When the longest-unrefreshed calendar among `events` last loaded successfully. Equal to
   * `fetchedAt` unless the events include a failing calendar's kept ones.
   */
  loadedAt: number;
  /**
   * When the card should next ask Home Assistant for this payload, in epoch
   * milliseconds: the earliest of the calendars' own refresh or retry deadlines.
   */
  nextAttemptAt: number;
  /** Bounds of the window they were asked for, as ISO strings, where that is known. */
  window?: { start: string; end: string };
  /**
   * The events as loaded, before any processing: what a card drew is compared with its live
   * subscriptions through these (`EventUtils.liveDrift`).
   */
  raw?: readonly CalendarEventData[];
}

/**
 * Cached events processed for the current config, plus what the cache knows about them.
 */
export interface EventSnapshot extends EventFetchResult {
  /** Whether it is from before a write, a refresh or a change its calendars told of, and so may be wrong. */
  outdated: boolean;
  /** Whether the payload is worth a network attempt now. */
  due: boolean;
  /** Whether a request for this exact query and window is already in flight. */
  inFlight: boolean;
}

/** Grouped events by day. */
export interface EventsByDay {
  weekday: string;
  day: number;
  month: string;
  timestamp: number;
  events: CalendarEventData[];
  weekNumber?: number | null;
  monthNumber?: number;
  /**
   * The day's to-dos, as `todos.js` composes them onto a card with lists (spec §4.1); opaque to
   * everything but its leaves (`rendering/todo-seam.ts`). Absent on every other day.
   */
  todos?: unknown;
  /** The run of the day's rows drawn, where List's columns divide it. Absent on a day drawn whole. */
  _part?: DayRun;
}

/** A run of a List day's rows, its to-dos' among them, in one of its columns. */
export interface DayRun {
  /** The first row, and the one after the last. */
  readonly from: number;
  readonly to: number;
  /**
   * What stands in for the day's date where the run starts after its first row: the date `again`,
   * for the eye alone, since the day's own is read before it; or `opens`, the first the page has
   * of the day.
   */
  readonly date?: 'again' | 'opens';
}

/**
 * Cache entry structure.
 *
 * Everything the card needs to decide when to ask Home Assistant again lives here rather
 * than on the card, so every card sharing the key, and the same card after a view switch,
 * reads one answer.
 */
export interface CacheEntry {
  /** Raw events as the API returned them, plus kept events of failed calendars. */
  events: CalendarEventData[];
  /** When this entry was written. */
  timestamp: number;
  /** Entry-specific lifetime, used for a successful but empty result. */
  ttlMs?: number;
  /** Bounds of the window the events were fetched for, as ISO strings. */
  window?: { start: string; end: string };
  /** Last successful fetch per calendar. */
  lastSuccess?: Record<string, number>;
  /** Calendars that failed on the attempt that wrote this entry. */
  failedEntities?: string[];
  /** Consecutive attempts for this key that had at least one failure. */
  failureCount?: number;
  /** Earliest time a failing entry is worth another network attempt. */
  retryAt?: number;
  /**
   * Set when a calendar write may have changed one of its calendars after it was fetched: it
   * is still drawn, and refetched by the next load that would otherwise trust it.
   */
  expired?: boolean;
}

// -----------------------------------------------------------------------------
// USER INTERACTION
// -----------------------------------------------------------------------------

/** Action configuration for tap and hold actions. */
export interface ActionConfig {
  action: string;
  navigation_path?: string;
  service?: string;
  service_data?: object;
  url_path?: string;
  open_tab?: string;
}

// -----------------------------------------------------------------------------
// HOME ASSISTANT INTEGRATION
// -----------------------------------------------------------------------------

/** Home Assistant interface. */
export interface Hass {
  /** Every entity Home Assistant knows about, as full state objects. */
  states: Record<string, HassEntity>;
  callApi: (method: string, path: string, parameters?: object) => Promise<unknown>;
  callService: (domain: string, service: string, serviceData?: object) => void;
  locale?: {
    language: string;
    time_format?: string;
    /** Home Assistant's numeric date-format preference. */
    date_format?: string;
    /** The pattern behind `date_format: custom`, such as `YYYY-MM-DD` (Home Assistant 2027.1). */
    date_format_custom?: string;
    /** Home Assistant's first-weekday profile setting: a weekday name, or 'language'. */
    first_weekday?: string;
    /**
     * The profile's time zone setting: `server` for Home Assistant's own zone, `local` for the
     * browser's. It decides the zone the card draws in (`zone-loader.ts` › `cardZone`), and the
     * zone `time` visibility conditions are read in (`conditionTimeZone`).
     */
    time_zone?: string;
  };
  /** The person viewing the dashboard; `user` visibility conditions compare its id. */
  user?: { id: string; name?: string; is_admin?: boolean };
  /**
   * Home Assistant's entity, device and area registries, as its frontend holds them. Read by
   * `location` visibility conditions alone: to find the viewer's person, and the zones a target
   * names through a device, area, floor or label (`utils/visibility.ts`).
   */
  entities?: Record<
    string,
    {
      entity_id: string;
      device_id?: string | null;
      area_id?: string | null;
      labels?: string[];
      /**
       * The integration it belongs to. Read by a card with to-do lists, whose completions confirm
       * by the item vanishing on integrations that drop completed items (`todos.js`), and by the
       * editor, which tells Google's Birthdays calendar with it.
       */
      platform?: string;
      /**
       * The registry's translation key: what a platform's entity is, apart from its name. The
       * editor reads it, with `platform`, to tell Google's Birthdays calendar.
       */
      translation_key?: string;
    }
  >;
  devices?: Record<
    string,
    { id: string; area_id?: string | null; parent_device_id?: string | null; labels?: string[] }
  >;
  areas?: Record<string, { area_id: string; floor_id?: string | null; labels?: string[] }>;
  /**
   * Home Assistant's services, by domain. Read by the editor's warm-up alone, which holds a
   * configured action again once they move (`rendering/editor/element.ts` › `_finishWarmUp`).
   */
  services?: Record<string, unknown>;
  /**
   * The language Home Assistant's own interface is drawn in. With `translationMetadata`, it
   * decides which way the dashboard runs: Home Assistant sets the document's `dir` from
   * `translationMetadata.translations[language].isRTL` (`computeRTLDirection` in its frontend),
   * and the card reads the same two fields rather than measuring the result. Optional because a
   * non-standard `hass` may omit either.
   */
  language?: string;
  /** Home Assistant's list of interface languages; only whether each runs right to left is read. */
  translationMetadata?: {
    translations?: Record<string, { isRTL?: boolean } | undefined>;
  };
  /**
   * Home Assistant's core configuration. Only the fields the card reads are declared.
   *
   * Optional, unlike in Home Assistant's own `HassConfig`, because a non-standard `hass`
   * may omit it, and the card then reads the weekend from the language instead.
   */
  config?: {
    /**
     * The home's country as an ISO 3166-1 alpha-2 code, or `null` when none is set. It
     * decides which days are the weekend; see {@link FormatUtils.getWeekendDays}. The
     * popover's place lookup reads it too, with the home's position below.
     */
    country?: string | null;
    /** Home Assistant's time zone, as an IANA name; pushed calendar events are written in it. */
    time_zone?: string;
    /**
     * Home Assistant's version, such as `2026.6.1`. Read by a card with a to-do list, which reads
     * lists from 2023.12 and writes to them from 2024.1 (`todos.js`), and for the notice of a save
     * left behind (`save-answers.ts`).
     */
    version?: string;
    /** Where the home is, which decides which of two towns of one name the popover maps. */
    latitude?: number;
    longitude?: number;
  };
  connection?: {
    subscribeEvents: (callback: (event: unknown) => void, eventType: string) => Promise<() => void>;
    subscribeMessage: <T = WeatherForecastMessage>(
      callback: (message: T) => void,
      options: SubscribeMessageOptions,
      subscription?: { resubscribe?: boolean },
    ) => Promise<() => void>;
    /** One-shot WebSocket request; not every custom-card `hass` also has `callWS`. */
    sendMessagePromise?: <T = unknown>(message: WebSocketMessage) => Promise<T>;
    /** Whether the websocket is open now. */
    connected?: boolean;
    /** `ready` fires each time the connection comes back, once it has subscribed again. */
    addEventListener?: (type: 'ready' | 'disconnected', listener: () => void) => void;
    /** Takes a listener `addEventListener` added off again. */
    removeEventListener?: (type: 'ready' | 'disconnected', listener: () => void) => void;
  };
  /** Sends a one-shot WebSocket command; optional so callers can degrade gracefully. */
  callWS?: <T = unknown>(message: WebSocketMessage) => Promise<T>;
  /** Home Assistant's theme state; the event popover is drawn dark while `darkMode` is on. */
  themes?: { darkMode?: boolean };
  /**
   * Home Assistant's own entity-state formatter.
   *
   * The second parameter is an **override**: `computeStateDisplay` resolves the value
   * as `state !== undefined ? state : stateObj.state`, so passing a forecast's
   * condition returns *that* condition's localized text rather than the entity's
   * current one. Optional because older or non-standard `hass` objects may omit it.
   */
  formatEntityState?: (stateObj: HassEntity, state?: string) => string;
  /**
   * Home Assistant's own string table.
   *
   * The editor reads it rather than writing one: `hui-action-editor` labels every entry
   * in an action dropdown with `localize('…action-editor.actions.' + action)`, so this is
   * the only seam through which a card-specific action can be given a translated name.
   * Optional because a non-standard `hass` may omit it, and the wrapper degrades to
   * Home Assistant's own raw-key fallback when it does.
   */
  localize?: (key: string, ...args: ReadonlyArray<unknown>) => string;
}

/** Weather forecast message structure received from Home Assistant. */
export interface WeatherForecastMessage {
  forecast: WeatherForecast[];
  forecast_type?: string;
  [key: string]: unknown;
}

/** Home Assistant subscribe message options. */
export interface SubscribeMessageOptions {
  type: string;
  /** Required by `weather/subscribe_forecast`, absent from `render_template`. */
  entity_id?: string;
  forecast_type?: string;
  [key: string]: unknown;
}

/**
 * A one-shot WebSocket command. `type` is the command name; everything else is
 * command-specific, which is why the rest is left open.
 */
export interface WebSocketMessage {
  type: string;
  [key: string]: unknown;
}

/**
 * Home Assistant's reply to `frontend/get_translations`.
 *
 * `resources` is a flat map of fully-qualified key to translated string — for the
 * weather component's states, `component.weather.entity_component._.state.<condition>`.
 */
export interface TranslationsResponse {
  resources?: Record<string, unknown>;
}

/**
 * One entry of Home Assistant's reply to `config/entity_registry/list`.
 *
 * Only the two fields the card reads are declared. A calendar's color lives in the
 * generic per-domain `options` blob rather than in a field of its own, and it is absent
 * from the compressed `list_for_display` shape that feeds `hass.entities` — so this
 * command is the only way to reach it.
 */
export interface EntityRegistryEntry {
  entity_id: string;
  options?: {
    calendar?: {
      color?: string | null;
    } | null;
  } | null;
}

/**
 * Successful `render_template` result pushed by Home Assistant.
 *
 * `result` is not necessarily a string: Home Assistant renders templates with
 * native type parsing enabled. `listeners.time` is true for templates that depend on
 * the current time.
 */
export interface RenderTemplateResult {
  result: unknown;
  listeners?: {
    all: boolean;
    domains: string[];
    entities: string[];
    time: boolean;
  };
}

/** Template error pushed by Home Assistant when `report_errors` is enabled. */
export interface RenderTemplateError {
  error: string;
  level: 'ERROR' | 'WARNING';
}

/** Home Assistant state object type. */
export interface HassEntity {
  /**
   * The entity's own id, and the reason this field is required rather than optional.
   *
   * `computeStateDisplay` builds its translation key from `computeDomain(stateObj.entity_id)`.
   * A state object without one produces `component.undefined.entity_component._.state.sunny`,
   * misses every table and falls through to the raw state. Every Home Assistant state
   * object carries this field.
   */
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
  context?: {
    id?: string;
    parent_id?: string;
    user_id?: string | null;
  };
}

/**
 * A single card recipe offered by the Home Assistant card picker after the user
 * selects an entity.
 *
 * The plain list recipe carries no `label`, so it reads as the card's own name; every
 * other entry is a labeled variant naming only what differs.
 */
export interface EntitySuggestion {
  label?: string;
  config: Record<string, unknown>;
}

/** Custom card registration interface for Home Assistant. */
export interface CustomCard {
  type: string;
  name: string;
  preview: boolean;
  description: string;
  documentationURL?: string;
  /**
   * Optional hook (Home Assistant 2026.6+) that offers this card for a picked
   * entity. Must be synchronous and should return `null`, never an empty array, when
   * there is nothing to offer.
   *
   * Older Home Assistant versions ignore this key.
   */
  getEntitySuggestion?: (hass: Hass, entityId: string) => EntitySuggestion[] | null;
}

// -----------------------------------------------------------------------------
// UI SUPPORT
// -----------------------------------------------------------------------------

/** Interface for language translations. */
export interface Translations {
  loading: string;
  noEvents: string;
  /** What an empty day says instead while a calendar shown could not be loaded (backlog item 782). */
  noEventsLoaded: string;
  /** At the ends of columns that scroll on, once nothing came for a year: how far was looked, `{month}`. */
  noEventsUntil: string;
  noEventsSince: string;
  /** What a lane of one day says that holds nothing. */
  laneEmpty: string;
  /** Said over a year that holds nothing Year draws. */
  yearEmpty: string;
  error: string;
  /** Label before the names of calendars that could not be loaded. */
  loadFailed: string;
  /** The button beside a calendar that could not be loaded, which asks for the events again. */
  retry: string;
  /** The title a new event drawn in a grid shows until it has one of its own. */
  newEvent: string;
  /**
   * Home Assistant's notification once a drag in a grid has moved an event, with `{time}` where
   * its new start goes: "Moved to 13:45", or with the weekday before it where the event moved to
   * another day, "Moved to Thu 13:45". A language whose preposition would have to agree with
   * either reading writes a form that takes both, as Italian does with "Nuovo orario: {time}".
   */
  movedTo: string;
  /** The notification's button that moves the event back where it was. */
  undo: string;
  /**
   * The add form's word when a new event went to some of its calendars and not others (backlog
   * item 861), with `{calendars}` where the calendars it was not added to go, joined as a list
   * ("Ben and Mia"), and `{reason}` where Home Assistant's own words go. A language whose
   * preposition would have to agree with the names writes a form that takes any, as Polish does
   * with "Nie dodano – {calendars}: {reason}".
   */
  notAddedTo: string;
  /**
   * The add form's word for the calendars a new event on several went to without an answer, as
   * the connection dropped (backlog item 861), with `{calendars}` where they go, joined as a list.
   */
  notConfirmedIn: string;
  /**
   * The word for the calendars a new event did go to, beside those it did not, where the add form was
   * left behind with its page, with `{calendars}` where they go, joined as a list. In the form of
   * `notAddedTo`.
   */
  addedTo: string;
  allDay: string;
  multiDay: string;
  /**
   * A time an event runs until, with `{time}` where the reading goes: "until {time}", "until
   * 1:35". The last day of a timed event drawn a day at a time reads it, as does a wide month's
   * later day of an overnight event. Apart from `multiDay`, which a date follows: Spanish writes
   * "hasta el viernes" but "hasta las 1:35", French "jusqu'au vendredi" but "jusqu'à 1:35".
   */
  untilTime: string;
  /**
   * What puts a time in a sentence, "at" in "ends tomorrow at 0:30". A language that marks the
   * time itself writes a template with `{time}` where the reading goes, as Hungarian does with
   * its suffix: "{time}-kor". Korean writes "{time}", the reading with nothing before it.
   */
  at: string;
  /**
   * What joins two parts of an event's time where English writes ", ": the all-day label and
   * what follows it ("All day, ends tomorrow"), and a start time and the sentence saying when it
   * ends ("22:30, ends tomorrow at 0:30"). Chinese writes "，", which carries its own space, and
   * Thai a space alone, as both write a pause between two clauses.
   */
  separator: string;
  /**
   * The date column's month names. An end phrase's date is the browser's, in CLDR's form for
   * the language; these stand in for it only where the browser has no data for the language.
   */
  months: string[];
  daysOfWeek: string[];
  /**
   * The weekday as it reads in an end phrase, after `multiDay`: in lower case where the
   * language writes it so inside a date, and in the case `multiDay` governs ("do pátku"). The
   * browser writes the rest of that date and puts this where CLDR puts its weekday.
   */
  fullDaysOfWeek: string[];
  /**
   * "Ends today" and "ends tomorrow". A timed event's end time follows the phrase, unless the
   * phrase marks its place with `{at}`, as Hungarian does to put the time before its verb:
   * "holnap {at} ér véget". An all-day event reads the phrase without the word holding it, so
   * a particle written onto the time goes with it: Korean "내일 {at}에 종료" reads "내일 종료".
   */
  endsToday: string;
  endsTomorrow: string;
  /**
   * Which day of a multi-day event a row stands for (`show_progress_bar`), with `{day}` and
   * `{days}` where the two numbers go: "Day {day} of {days}", "Day 2 of 3". A language whose
   * words would have to agree with the sound of a number writes a form that leaves both bare,
   * as Finnish does with "Päivä {day}/{days}".
   */
  dayOfEvent: string;
  /**
   * An event's whole length on a row that shows only part of it (`show_duration`), with
   * `{duration}` where the browser's words for it go: "{duration} total", "8 hr total". The
   * parentheses around it are the card's.
   */
  durationTotal: string;
  /**
   * How long an event under way has left (`show_time_left`), with `{duration}` where the
   * browser's words for it go: "{duration} left", "47 min left". Worded so nothing in it agrees
   * with the number, since the duration can be one minute or many: an adverb ("noch {duration}",
   * "{duration} kvar") or the event as the subject ("termina en {duration}").
   */
  timeLeft: string;
  /** How many days an event runs, in Year's Dates after them: "lasts 15 days". */
  lasts: string;
  /** In Year's Dates, an event that began in an earlier month: "since Wed, Dec 23, until Wed, Jan 6". */
  sinceUntil: string;
  /** What unfolds the events of the year that are over, in Year's Dates, with their number. */
  yearEarlier: string;
  /** The header toolbar's view switcher, one name per layout; `viewList` names Agenda's List. */
  viewAgenda: string;
  viewList: string;
  viewGrid: string;
  viewMonth: string;
  viewYear: string;
  /**
   * The To-dos view's name: the switcher's entry beside the layouts and its pictogram's name, on a
   * card with to-do lists (spec §19.1).
   */
  viewTodos: string;
  /**
   * The view switcher's name, which its group carries for assistive technology, and the name of
   * the menu it opens where a narrow card collapses it into one button: "Layout".
   */
  layout: string;
  /**
   * That button's name and tooltip, with `{view}` where the selected view's name goes:
   * "Layout: {view}", "Layout: Month".
   */
  layoutCurrent: string;
  /**
   * The modes a layout is drawn in, on the button beside the date and in its menu
   * (`config/v8/modes.ts`), where a phone's heading row has room for a short word alone.
   */
  modeSummary: string;
  modeDayCards: string;
  modeDay: string;
  /** Grid's mode for more than one day, said before the number: "Several Days, 5 Days". */
  modeSeveral: string;
  /**
   * The same with its number, a form per plural category the language needs from 1 to 31, by its
   * CLDR name: `one=1 Day|other={count} Days` (`intl-locales.ts` › `countedText`).
   */
  modeDays: string;
  modeFullMonth: string;
  modeWeeks: string;
  /** Weeks with their number, 1 to 6, written as {@link modeDays}. */
  modeWeekCount: string;
  /** Month's small month with a day's list. */
  modeDayList: string;
  /** Year as a row of days for each month. */
  modePlanner: string;
  /** Year as one column of dates. */
  modeDates: string;
  modeMonthColumns: string;
  lineMonthColumns: string;
  modeMonths: string;
  /** `{count}` months side by side, by plural form. */
  modeMonthCount: string;
  /** What each mode shows, in a line under its name. */
  lineList: string;
  lineColumnList: string;
  lineDayCards: string;
  lineSummary: string;
  lineDay: string;
  lineDays: string;
  lineFullMonth: string;
  lineWeeks: string;
  lineDayList: string;
  linePlanner: string;
  lineDates: string;
  /** The menu's switch for a lane per person. */
  lanes: string;
  /** List with its days in columns. */
  modeColumnList: string;
  /** Before the number of days in the menu, and the button that goes back to the author's. */
  days: string;
  auto: string;
  /** The same written out, for assistive technology: "Days, 5, Automatic". */
  automatic: string;
  fewerDays: string;
  moreDays: string;
  fewerWeeks: string;
  moreWeeks: string;
  fewerMonths: string;
  moreMonths: string;
  /** Under a number the card has no room for: "7 where there is room". */
  whereRoom: string;
  /** The menu's line about who has a lane of their own, and how many do: "2 of 4". */
  ownLane: string;
  ownLaneCount: string;
  /** Under the list, while everybody has one. */
  ownLaneHint: string;
  /** The lane everybody else shares, in the menu and over that lane. */
  othersLane: string;
  /** Under the list, once another check could not go. */
  twoLanesAtLeast: string;
  /** Said by the mode button while that lane is hidden. */
  othersHidden: string;
  /** The menu's last line, naming the modes left out at this width, `{modes}` joined by commas. */
  widerCard: string;
  /** The same for a mode the card is too low for. */
  tallerCard: string;
  /** The button's name for assistive technology: "Mode: Day Cards". */
  modeNow: string;
  /** Says that the open lists left a mode no room, `{mode}` its name. */
  listsOver: string;
  /**
   * The name and tooltip of the toolbar's button that opens the card full size
   * (`toolbar.overlay`), and of a button of the configuration's own that does with no name of its
   * own: "Open full size".
   */
  openFullSize: string;
  /**
   * What opens a day inside the card: the button that ends the Day Panel, and, before the day's own
   * name, a date a press opens (backlog item 772): "Open Day".
   */
  openDay: string;
  /**
   * What a month day says in its last line about the events it has no room for, with `{count}`
   * where their number goes: "+{count} more", "+2 more".
   */
  moreEvents: string;
  /** What of a day lies before the hours in view, and after them. */
  countEarlier: string;
  countLater: string;
  /**
   * How many events a month day holds, as its cell is named for assistive technology, with
   * `{count}` where the number goes: `eventCountOne` for the numbers the language's plural rules
   * call "one" ("{count} event"), `eventCount` for every other ("{count} events"). A language
   * whose other numbers need more than one form writes one that reads for all of them, as Polish
   * does with "Wydarzenia: {count}". A day without events reads `noEvents`.
   */
  eventCount: string;
  eventCountOne: string;
  /**
   * How many items of a day in Agenda's Summary have ended, where that is all its line says, with
   * `{count}` where the number goes. It reads for every number, as Polish does with
   * "Zakończone: {count}".
   */
  dayEnded: string;
  /**
   * How many events and to-dos a day of the Summary holds, two at least, on a line too narrow for
   * any of them, in a form that reads for each of those numbers.
   */
  itemCount: string;
  /**
   * The calendar filter's button while its chips scroll, with `{count}` where the number of
   * calendars and lists it lists goes ("Calendar filter, 10 calendars"). Never fewer than four,
   * since a strip shows three; a language whose numbers need more than one form writes one that
   * reads for all of them, as Polish does with "kalendarze: {count}".
   */
  filterTotal: string;
  /**
   * What the filter's button says after its name while this device hides more than the
   * configuration starts hidden, and its status after Hide all, with `{names}` where the profiles
   * go ("Hidden: Anna, Ben").
   */
  filterHidden: string;
  /** The calendar filter's menu: the buttons that show every calendar it lists, or hide them. */
  showAll: string;
  hideAll: string;
  /**
   * The line at that menu's foot, saying how far its choice reaches: on a card of calendars, and on
   * one whose filter offers its to-do lists too.
   */
  filterScope: string;
  filterScopeLists: string;
  filterScopeFullSize: string;
  /** What the card says in place of its days while the filter hides every calendar on it. */
  calendarsHidden: string;

  /** Under a small month too low for its day's list: that a press on a date opens it. */
  tapDate: string;

  /**
   * A card's first stop, seen by the keyboard alone, which passes the toolbar and a sidebar: to the
   * days, or in the To-dos view to the list shown.
   */
  skipToEvents: string;
  skipToTodos: string;
  /** Between a small month and the Day List beside it: to the way back behind the list. */
  skipDays: string;

  /** From the Day List beside a small month back to its weeks, on a button only the keyboard sees. */
  backToMonth: string;
  /**
   * The button that shows the whole month over the days' list again, or the card's own number of weeks,
   * and the one that shows one week.
   */
  showMonth: string;
  showWeeks: string;
  showWeek: string;

  /** That list's own name, for assistive technology: "Days". */
  dayList: string;

  /** In the name of a day's "+N more": how many of what it counts have ended, with `{count}`. */
  endedCount: string;

  /**
   * The filter's menu on a card with lists (A23): `filterProfiles` its one heading over every
   * profile, "Profiles"; `filterSources` a profile's disclosure button's name, with `{name}` where
   * the profile's name goes ("Anna: calendars and lists").
   */
  filterProfiles: string;
  filterSources: string;
  /**
   * The second line of a shared space's row in that menu when it has no look of its own, naming
   * the calendars and lists it holds, with `{names}` where the list goes ("From Anna, Ben and
   * Mia").
   */
  groupSources: string;
  /**
   * The filter's Only (backlog item 823). `only` is its control's word, "Only"; `showOnly` its
   * picker's heading, "Show only"; `notAssigned` the picker's entry for the to-dos nobody took. With
   * `{name}` where a person's or a shared space's name goes: `onlyName` the line that says what it
   * shows where the chips fold ("Only Anna"); `showOnlyName` a menu row's Only button's name
   * ("Show only Anna"); `onlyChosen` the control's name while it shows one ("Show all or change
   * selection, only Anna shown"), `onlyEveryone` its name while it shows everyone; `onlyStatus` and
   * `everyoneShown` what a status region says after a press ("Only Anna shown.", "Everyone shown.").
   */
  only: string;
  showOnly: string;
  notAssigned: string;
  onlyName: string;
  showOnlyName: string;
  onlyChosen: string;
  onlyEveryone: string;
  onlyStatus: string;
  everyoneShown: string;
  /**
   * What a private calendar's event says in place of its title, and in its event popover in place
   * of its location and description, after a lock (`EntityConfig.private`). The adjective a
   * calendar app marks a private event with, not the noun for privacy.
   */
  private: string;
}

// -----------------------------------------------------------------------------
// PROJECTION CHECKS
// -----------------------------------------------------------------------------

/**
 * Every member of `T` except those named in `Except`, each one required but allowed to be
 * `undefined`.
 *
 * A hand-written projection that ends in `satisfies` this type has to name every member of
 * `T`: one left out is a `tsc` error naming it, and so is one `T` does not declare, or one
 * named in `Except`. `normalizeEntities` and `groupEventsByDay`'s display copy end in it. It
 * checks that each member is named with a value of its type, not where the value came from:
 * `x: undefined` passes for any optional member.
 *
 * Keyed through `keyof Required<T>`, so no member comes out optional however TypeScript reads
 * the mapping. The tempting `{ [K in keyof T]-?: T[K] | undefined }` does not work: its `-?`
 * strips the written `| undefined` along with the optional flag, so it rejects every member
 * left unset. `Except` is held to `keyof T`, so a member a projection leaves out on purpose
 * has to be a real one, and renaming it in `T` breaks the list rather than going unnoticed.
 */
export type EveryMember<T, Except extends keyof T = never> = {
  [K in Exclude<keyof Required<T>, Except>]: T[K] | undefined;
};
