/**
 * The page registry: where every field the builders build is drawn.
 *
 * Placement, headings and their order are the approved page map, and each field's appearance
 * says how a page shows it. Nothing here decides whether a field exists; the builders do, and
 * `tests/editor-page-registry.test.ts` reconciles this table against everything they build, in
 * both directions, over the whole gate corpus, and pins where each field goes against that map.
 */

import {
  mdiCalendarFilterOutline,
  mdiCalendarMultipleCheck,
  mdiCalendarText,
  mdiCalendarToday,
  mdiCalendarWeekBegin,
  mdiCardTextOutline,
  mdiCheckboxMultipleMarkedOutline,
  mdiFullscreen,
  mdiGestureTapButton,
  mdiMonitorCellphone,
  mdiResize,
  mdiViewDashboardOutline,
  mdiWeatherPartlyCloudy,
} from '@mdi/js';

import { type FieldId, parseFieldId } from './field-index';
import { destination } from './routing';
import { entityConfigKeys } from './schemas/entity';
import { configKeysForField } from './synthetic';
import { WEATHER_ENTITY } from './weather-fields';
import { type Scope, isLayoutCopyPath } from './workspace';
import type * as Types from '../../config/types';
import { VIEWS, appliesToView, entityScopeFor } from '../../config/view';

export type PageId =
  | 'opening'
  | 'which_events'
  | 'card_header'
  | 'events_weather_language'
  | 'day_header'
  | 'events'
  | 'size_spacing'
  | 'weather'
  | 'taps_refresh'
  | 'year'
  | 'full_size'
  | 'start'
  | 'todos';

export type FamilyId = 'compact_mode' | 'past_days' | 'weekend_colors' | 'replace';

/**
 * How a page shows a field.
 *
 * - `essential`: always live while present.
 * - `add`: live when stored, inherited and different, or added; else in its heading's Add row.
 * - `kept`: live as `add` is, but never offered in an Add row: a setting another has replaced,
 *   drawn only so a card that still holds it can read and clear it.
 * - `with`: a mode control's value field, live with its mode. Match Against serves two lists,
 *   so it names both, and either asks for it.
 * - `family`: shown, added and removed with its family.
 * - `chips`: drawn as a toggle chip (`chips.ts`), with the other chips of its kind on its page.
 * - `qualifies`: what a pressed toolbar control offers, drawn as its qualifier line under the
 *   chips while that control is pressed, with no head row: Layouts in Switcher's checkboxes.
 * - `segmented`: drawn as a card-built radio group of its options with no head row: Start Date's
 *   chips.
 * - `button-rows`: one of the toolbar's own buttons' fields, drawn in each button's row.
 * - `copy`: a whole-card setting drawn here, editable, though its home is a Whole Card page, where
 *   it is placed with its own appearance: Start Date beside Days To Show. It writes what its home
 *   writes and says Whole Card. Card Height's copies on Card & Header go the other way, a layout's
 *   setting on a Whole Card page, drawn only on a card of lists alone (`TODO_ONLY_COPIES`).
 * - `reference`: a whole-card setting named here by a row that opens it on its Whole Card page,
 *   with its value: First Day Of Week under Weeks.
 *
 * A copy or a reference is not a placement: `placementOf`, search and every other walk of where a
 * setting lives read the field's home alone (`isBorrowed`).
 */
export type Appearance =
  | 'essential'
  | 'add'
  | 'kept'
  | { readonly with: FieldId | ReadonlyArray<FieldId> }
  | { readonly family: FamilyId }
  | { readonly chips: 'parts' | 'toolbar' }
  | { readonly qualifies: FieldId }
  | 'segmented'
  | 'button-rows'
  | 'copy'
  | 'reference';

/**
 * The copies drawn only on a card with to-do lists and no calendar: Card Height under Card &
 * Header's General, whose home is Size & Spacing, and the event text, time text and two-digit hours
 * the To-dos view reads from the card's root, under To-do Text, whose home is Text & Spacing. Such a
 * card draws no layout, so its overview withholds the Layouts block and every layout's page with it
 * (spec §18.1), while the card still takes its height and its cap from `card_height` and
 * `card_max_height`, and its to-dos' sizes and hours from `event_font_size`, `time_font_size` and
 * `time_two_digit_hours`, as the YAML writes them at the root, which is what Card & Header, a page
 * no layout owns, edits. Any other card reaches them on its layouts' pages, where a copy would only
 * repeat them.
 */
export const TODO_ONLY_COPIES: ReadonlySet<FieldId> = new Set([
  'layout:height_mode',
  'layout:fixed_height',
  'layout:maximum_height',
  'events:event_font_size',
  'events:time_font_size',
  'events:time_two_digit_hours',
]);

/**
 * Whether a registry entry draws a setting whose home is elsewhere.
 *
 * @param appearance - The entry's appearance
 * @returns `true` for a copy or a reference
 */
export function isBorrowed(appearance: Appearance): appearance is 'copy' | 'reference' {
  return appearance === 'copy' || appearance === 'reference';
}

/**
 * What a page draws besides its fields, at one heading. `start-modes` is the mode the starting layout
 * opens in, with a link to where it is set; `start-widths` is which start applies at which width, while
 * there are two; `other-starts` is who opens a layout in another mode than its own, a narrow card or
 * full size, with a link to where each is set; `full-size-lines` lists what `overlay:`
 * holds beyond the Full Size page's own settings; `full-size-link` is the line leading to that
 * page, drawn while a tap or a hold opens it; `todos-full-size-link` is the same line, drawn while
 * Offered On keeps the To-dos view for the card opened full size and something opens it;
 * `lane-spaces` says how several things that are no person take one lane, while some have lanes apart;
 * `scrolls-on` where the days end or don't: that Column List goes by no number of them, or that a card
 * without a height ends with them;
 * `todo-facts` is what a to-do list can do, read from Home Assistant; `rules` is a calendar entry's
 * rules (`rules.ts`).
 */
export type HeadingExtra =
  | 'own-buttons'
  | 'rules'
  | 'split'
  | 'start-modes'
  | 'start-widths'
  | 'other-starts'
  | 'full-size-lines'
  | 'full-size-link'
  | 'todos-full-size-link'
  | 'lane-spaces'
  | 'scrolls-on'
  | 'own-rows'
  | 'todo-facts';

/** One heading of a page, and the fields under it in order. */
export interface HeadingDef {
  /** String key of the heading. */
  readonly key?: string;
  /** A different heading in one layout: Icon & Badge is Icons in Grid. */
  readonly keyByView?: Partial<Record<Types.EffectiveView, string>>;
  /** The line under the heading, as Countdown & Progress has today; a family's is its own. */
  readonly helperKey?: string;
  /** A different line under the heading in one layout: Card Size & Spacing's in Month. */
  readonly helperKeyByView?: Partial<Record<Types.EffectiveView, string>>;
  /**
   * Whether the heading's title in Month already says its settings act on the Day List and the
   * Day Panel alone, so they leave out the marker that says the same (`plan.ts` ›
   * `MONTH_DAY_LIST_OPTIONS`). Search results and Month's other pages keep it.
   */
  readonly namesDayList?: true;
  readonly fields: ReadonlyArray<readonly [FieldId, Appearance]>;
  /**
   * A reference row named by another string than its setting's label, where that label reads only
   * under its home's heading: Offered On is To-dos View beside Full-Size Settings' switcher.
   */
  readonly referenceLabelKeys?: Readonly<Record<FieldId, string>>;
  readonly extras?: ReadonlyArray<HeadingExtra>;
  /**
   * A link to the heading on another page that answers the neighboring question, led by
   * `textKey`, the question it answers ("Dates of past days:").
   */
  readonly crossLink?: {
    readonly page: PageId;
    readonly heading: string;
    readonly textKey: string;
  };
  /**
   * A line pointing to a setting on the same page that answers the question people bring to this
   * heading by mistake, led by `textKey`: Who Sees It's to Days of the Week. Following it opens the
   * setting, added where it waits in an Add row.
   */
  readonly pointer?: { readonly field: FieldId; readonly textKey: string };
  /**
   * A line after `after`, led by `textKey`, linking to `to` in each layout the card can show that
   * offers it: Days To Show beside Start Date, each layout's forecast beside the entity. `to` has a
   * value per layout, which a whole-card page cannot hold.
   */
  readonly layoutLinks?: {
    readonly after: FieldId;
    readonly to: FieldId;
    readonly page: PageId;
    readonly textKey: string;
  };
}

/** One section page. */
export interface PageDef {
  readonly id: PageId;
  readonly titleKey: string;
  readonly iconPath: string;
  readonly noteKey?: string;
  /** A line one layout's page draws under its head, as Month's Event Appearance does. */
  readonly noteKeyByView?: Partial<Record<Types.EffectiveView, string>>;
  readonly headings: ReadonlyArray<HeadingDef>;
  /**
   * The line under the page's row: what to expect on the page, the same whatever the card holds.
   * A row describes its page rather than naming values, which read as a riddle at a glance.
   */
  readonly descriptionKey: string;
  /** Another line on one layout's own page, where the layouts' pages hold different things. */
  readonly descriptionKeyByScope?: Partial<Record<Scope, string>>;
}

const E = 'essential';
const A = 'add';
const PART: Appearance = { chips: 'parts' };
const CONTROL: Appearance = { chips: 'toolbar' };

/**
 * A mode value.
 *
 * @param mode - The mode control, or the controls any one of which asks for it
 * @returns The appearance
 */
function withMode(mode: FieldId | ReadonlyArray<FieldId>): Appearance {
  return { with: mode };
}

/**
 * A family member.
 *
 * @param family - The family
 * @returns The appearance
 */
function member(family: FamilyId): Appearance {
  return { family };
}

const W = 'weather:weather.';

export const PAGES: ReadonlyArray<PageDef> = [
  {
    // What a layout shows before anyone presses it: the mode, the days, the hours, and who stands beside
    // whom. Ahead of which events show and how they look, since it is what a layout is opened for, and
    // Year's page asks the same under the same name.
    id: 'opening',
    titleKey: 'page.opening',
    iconPath: mdiViewDashboardOutline,
    descriptionKey: 'page.opening.description',
    descriptionKeyByScope: {
      agenda: 'page.opening.description.agenda',
      grid: 'page.opening.description.grid',
      month: 'page.opening.description.month',
    },
    headings: [
      {
        // Which mode it opens in, which viewers can pick, then what each has of its own.
        key: 'heading_month_modes',
        extras: ['other-starts'],
        fields: [
          ['layout:list.start', E],
          ['layout:list.modes', A],
          ['layout:list.lines', A],
          ['layout:time_grid.start', E],
          ['layout:time_grid.modes', A],
          ['layout:month.start', E],
          ['layout:month.modes', A],
          ['layout:month.weeks', A],
        ],
      },
      {
        // Column List's columns, right under the modes it is one of.
        key: 'heading_column_list',
        fields: [['layout:list.column_width', A]],
      },
      {
        // How many days, whether they go on after those, and from when. Start Date is the whole card's, at home on Events, Weather &
        // Language; it stays editable here, where it is set together with the days it starts.
        key: 'heading.date_range',
        extras: ['scrolls-on'],
        fields: [
          ['content:days_to_show', E],
          ['layout:scroll', A],
          ['content:start_date_mode', 'copy'],
          ['content:start_date_fixed', 'copy'],
          ['content:start_date_offset', 'copy'],
        ],
      },
      {
        // Grid's hours, after the days, and whether the rest of the day is a scroll away: they bound
        // which events show first, as the dates do.
        key: 'heading_hours',
        fields: [
          ['layout:time_grid.start_time', E],
          ['layout:time_grid.end_time', E],
          ['layout:time_grid.scroll', A],
          ['layout:next_day_mode', A],
          ['layout:next_day_time', withMode('layout:next_day_mode')],
        ],
      },
      {
        // Everyone side by side within those days: whether, then whether viewers may change that, then
        // what names them.
        key: 'heading_lanes',
        extras: ['lane-spaces'],
        fields: [
          ['layout:lanes', E],
          ['layout:time_grid.lanes_switch', A],
          ['layout:time_grid.lane_headers', A],
        ],
      },
    ],
  },
  {
    id: 'which_events',
    titleKey: 'page.which_events',
    iconPath: mdiCalendarFilterOutline,
    noteKey: 'page.which_events.note',
    descriptionKey: 'page.which_events.description',
    headings: [
      {
        key: 'heading.selection_and_order',
        fields: [
          ['content:event_type', 'reference'],
          ['content:filter_duplicates_mode', A],
          ['content:duplicate_accent_color', A],
          ['content:event_order', A],
          ['content:skip_first_events', A],
        ],
      },
      {
        key: 'heading.past_events',
        crossLink: {
          page: 'day_header',
          heading: 'past_days',
          textKey: 'nav.cross_link.past_days',
        },
        fields: [
          ['content:show_past_events', E],
          ['events:past_event_opacity', A],
        ],
      },
      {
        // All-day and multi-day events together: how a long event is split or drawn as a banner,
        // and how many rows Grid's all-day band gives them.
        key: 'heading_allday_multiday',
        fields: [
          ['content:split_multiday_events', A],
          ['content:multiday_banners', A],
          ['layout:time_grid.allday_band_max_rows', A],
        ],
      },
      {
        key: 'heading_nothing',
        fields: [
          ['content:show_empty_days', E],
          ['content:show_empty_today', E],
          ['content:empty_day_text', E],
          ['content:empty_day_color', A],
          ['content:hide_when_empty', 'reference'],
        ],
      },
      {
        key: 'compact_mode',
        fields: [
          ['content:compact_days_to_show', member('compact_mode')],
          ['content:compact_events_to_show', member('compact_mode')],
          ['content:compact_events_complete_days', member('compact_mode')],
        ],
      },
    ],
  },
  {
    id: 'card_header',
    titleKey: 'panel.card',
    iconPath: mdiCardTextOutline,
    descriptionKey: 'panel.card.description',
    headings: [
      {
        key: 'heading.general',
        fields: [
          ['card:title', E],
          ['card:title_font_size', A],
          ['card:title_color', A],
          ['card:background_color', A],
          // A card of lists alone keeps its size here, beside its background, since it draws no
          // layout and its overview no Layouts block to reach Size & Spacing through: Card Height
          // as Layout Defaults sets it, which is the size such a card reads (`TODO_ONLY_COPIES`).
          ['layout:height_mode', 'copy'],
          ['layout:fixed_height', 'copy'],
          ['layout:maximum_height', 'copy'],
        ],
      },
      {
        // A card of lists alone reads these from the root for its To-dos view, which no layout's
        // Text & Spacing is reached to set (`TODO_ONLY_COPIES`).
        key: 'heading.todo_text',
        helperKey: 'heading.todo_text.helper',
        fields: [
          ['events:event_font_size', 'copy'],
          ['events:time_font_size', 'copy'],
          ['events:time_two_digit_hours', 'copy'],
        ],
      },
      {
        key: 'heading_toolbar',
        fields: [
          ['card:toolbar.show', E],
          // The sidebar button, on a card with to-do lists: it leads the toolbar, so its chip leads
          // the chips (spec §18.4).
          ['card:toolbar.todos', CONTROL],
          ['card:toolbar.add_event', CONTROL],
          ['card:toolbar.view_switcher', CONTROL],
          // It comes with the switcher unless set by itself, so it stands beside it.
          ['card:toolbar.mode_button', CONTROL],
          // A chip like the others; which form it takes is its qualifier line under the chips.
          ['card:toolbar.legend', CONTROL],
          ['card:toolbar.reset', CONTROL],
          ['card:toolbar.refresh', CONTROL],
          ['card:toolbar.search', CONTROL],
          ['card:toolbar.overlay', CONTROL],
          ['card:toolbar.navigation', CONTROL],
          // Layout Switcher's qualifier line, drawn under the chips while it is pressed.
          ['card:toolbar.view_switcher_layouts', 'reference'],
          ['card:toolbar.size', A],
        ],
      },
      {
        key: 'toolbar.buttons.heading',
        extras: ['own-buttons'],
        fields: [
          ['button:icon', 'button-rows'],
          ['button:name', 'button-rows'],
          ['button:entity', 'button-rows'],
          ['button:tap_action', 'button-rows'],
        ],
      },
      {
        // The last thing over the days, in every layout that has it, as it is under the toolbar.
        key: 'heading.now_next',
        fields: [
          ['card:now_next', A],
          ['card:now_next_font_size', A],
        ],
      },
    ],
  },
  {
    // The whole card's own answers to a first setup's questions, each with one value for every
    // layout, in the order of the page's name: which events, the forecast, then the conventions
    // the card's dates and times are written in, language last, since few change it. Each is
    // also named on its topic, by a row that opens it here, or, for Start Date and the entity, by
    // a copy, where it is set together with a layout's own.
    id: 'events_weather_language',
    titleKey: 'page.events_weather_language',
    iconPath: mdiCalendarToday,
    descriptionKey: 'page.events_weather_language.description',
    headings: [
      {
        key: 'page.which_events',
        layoutLinks: {
          after: 'content:start_date_offset',
          to: 'content:days_to_show',
          page: 'opening',
          textKey: 'links.days_to_show',
        },
        fields: [
          ['content:start_date_mode', 'segmented'],
          ['content:start_date_fixed', withMode('content:start_date_mode')],
          ['content:start_date_offset', withMode('content:start_date_mode')],
          ['content:event_type', A],
          ['content:hide_when_empty', A],
        ],
      },
      {
        key: 'heading.forecast',
        layoutLinks: {
          after: WEATHER_ENTITY,
          to: `${W}position`,
          page: 'weather',
          textKey: 'links.forecast',
        },
        fields: [[WEATHER_ENTITY, E]],
      },
      {
        key: 'heading.format_language',
        fields: [
          ['content:first_day_of_week', E],
          ['content:time_format', E],
          ['content:secondary_calendar_mode', A],
          ['content:language_mode', A],
        ],
      },
    ],
  },
  {
    id: 'day_header',
    titleKey: 'panel.day_header',
    iconPath: mdiCalendarWeekBegin,
    descriptionKey: 'panel.day_header.description',
    headings: [
      {
        key: 'heading.date',
        fields: [
          ['day_header:date_vertical_alignment', A],
          ['day_header:weekday_font_size', A],
          ['day_header:weekday_color', A],
          ['day_header:day_font_size', A],
          ['day_header:day_color', A],
          ['day_header:show_month', E],
          ['day_header:month_font_size', A],
          ['day_header:month_color', A],
          ['content:secondary_calendar_mode', 'reference'],
        ],
      },
      {
        key: 'heading_gap_and_rule',
        fields: [
          ['day_header:column.day_header_gap', A],
          ['day_header:column.day_header_separator_width', A],
          ['day_header:column.day_header_separator_color', A],
          ['day_header:time_grid.day_header_gap', A],
          ['day_header:time_grid.day_header_separator_width', A],
          ['day_header:time_grid.day_header_separator_color', A],
        ],
      },
      {
        key: 'heading.weeks',
        fields: [
          ['content:first_day_of_week', 'reference'],
          ['day_header:week_number_mode', E],
          ['day_header:show_current_week_number', E],
          ['day_header:week_number_font_size', A],
          ['day_header:week_number_color', A],
          ['day_header:week_number_background_color', A],
        ],
      },
      {
        key: 'heading_today',
        helperKeyByView: { month: 'heading_today.month_note' },
        fields: [
          ['day_header:today_date_scale', A],
          ['day_header:today_date_font_weight', A],
          ['day_header:today_weekday_color', A],
          ['day_header:today_day_color', A],
          ['day_header:today_month_color', A],
          // Grid's and Month's today shading, beside the colors of today's date.
          ['layout:time_grid.today_background_color', A],
          ['layout:month.today_background_color', A],
        ],
      },
      {
        key: 'today_indicator',
        fields: [
          ['day_header:today_indicator_style', E],
          ['day_header:today_indicator_icon', withMode('day_header:today_indicator_style')],
          ['day_header:today_indicator_custom', withMode('day_header:today_indicator_style')],
          ['day_header:today_indicator_color', A],
          ['day_header:today_indicator_size', A],
          ['day_header:today_indicator_position', A],
        ],
      },
      {
        key: 'past_days',
        crossLink: {
          page: 'which_events',
          heading: 'heading.past_events',
          textKey: 'nav.cross_link.past_events',
        },
        fields: [
          ['day_header:past_date_opacity', member('past_days')],
          ['day_header:past_date_scale', member('past_days')],
          ['day_header:past_date_font_weight', member('past_days')],
        ],
      },
      {
        key: 'weekend_colors',
        fields: [
          ['day_header:weekend_weekday_color', member('weekend_colors')],
          ['day_header:weekend_day_color', member('weekend_colors')],
          ['day_header:weekend_month_color', member('weekend_colors')],
          // What lies behind it: behind the date in Agenda, behind the whole day in Grid and Month.
          ['layout:weekend_background_color', A],
          ['layout:time_grid.weekend_background_color', A],
          ['layout:month.weekend_background_color', A],
        ],
      },
    ],
  },
  {
    id: 'events',
    titleKey: 'panel.events',
    iconPath: mdiCalendarText,
    noteKeyByView: { month: 'page.month_rows.note' },
    descriptionKey: 'panel.events.description',
    headings: [
      {
        key: 'heading_details',
        // The ten parts each event shows, in the order an event shows them (D08). The calendar's
        // label is drawn before the time, so it comes first. Time left
        // follows the countdown, whose place it takes while an event runs, and comes before the bar
        // that follows it there.
        fields: [
          ['events:show_labels', PART],
          ['events:show_time', PART],
          ['events:show_end_time', PART],
          ['events:show_location', PART],
          ['events:show_description', PART],
          ['events:show_countdown', PART],
          ['events:show_time_left', PART],
          ['events:show_progress_bar', PART],
          ['events:show_duration', PART],
          ['events:show_now_indicator', PART],
          ['content:time_format', 'reference'],
          ['events:time_position', A],
        ],
      },
      {
        // Grid's now line beside the color the now marker takes in every layout.
        key: 'heading_event_state',
        fields: [
          ['layout:time_grid.show_now_line', A],
          ['events:now_color', A],
        ],
      },
      {
        // How Grid places events that share a time: how an event sits beside the others, before
        // how its parts look. Whether a day has lanes, the wider question, is on How It Opens.
        key: 'heading_overlapping_events',
        fields: [
          ['layout:time_grid.overlap_layout', A],
          ['layout:time_grid.max_simultaneous_events', A],
        ],
      },
      {
        key: 'heading_accent',
        fields: [
          ['events:accent_event_text', A],
          ['events:accent_color_mode', A],
          ['events:accent_color', withMode('events:accent_color_mode')],
          ['events:vertical_line_width', A],
          // The line through a day's items, drawn on the bars' axis at their width.
          ['events:day_line_mode', A],
          ['events:event_background_opacity', A],
        ],
      },
      {
        key: 'heading_title',
        fields: [
          ['events:event_font_size', A],
          // The size of the titles in the wide month's days, beside the one a day's list takes.
          ['layout:month.cell_event_font_size', A],
          ['events:event_color', A],
          ['events:title_max_lines', A],
          ['events:scroll_long_titles', A],
        ],
      },
      {
        key: 'heading_icon_and_badge',
        keyByView: { grid: 'heading_icons' },
        fields: [
          ['events:event_icon_vertical_alignment', A],
          ['events:allday_badge_position', A],
          ['events:allday_badge_style', withMode('events:allday_badge_position')],
          ['events:allday_badge_color_mode', withMode('events:allday_badge_position')],
          ['events:allday_badge_color', withMode('events:allday_badge_color_mode')],
        ],
      },
      {
        key: 'time',
        fields: [
          ['events:show_single_allday_time', A],
          ['events:show_multiday_allday_time', A],
          ['events:time_two_digit_hours', A],
          ['events:time_font_size', A],
          // The size of the times in the wide month's days, beside the one a day's list takes.
          ['layout:month.cell_time_font_size', A],
          ['events:time_color', A],
          ['events:time_icon_size', A],
          ['events:time_max_lines', A],
        ],
      },
      {
        key: 'location',
        fields: [
          ['events:show_location_allday', A],
          ['events:location_country_mode', A],
          ['events:location_country_pattern', withMode('events:location_country_mode')],
          ['events:location_font_size', A],
          ['events:location_color', A],
          ['events:location_icon_size', A],
          ['events:location_max_lines', A],
        ],
      },
      {
        key: 'description',
        fields: [
          ['events:show_description_allday', A],
          ['events:description_font_size', A],
          ['events:description_color', A],
          ['events:description_icon_size', A],
          ['events:description_max_lines', A],
        ],
      },
      {
        key: 'progress',
        helperKey: 'progress.helper',
        fields: [
          ['events:countdown_max_days', A],
          ['events:show_countdown_allday', A],
          ['events:countdown_once_per_day', A],
          ['events:countdown_exact_days', A],
          ['events:progress_bar_color', A],
          ['events:progress_bar_height', A],
          ['events:progress_bar_width', A],
        ],
      },
    ],
  },
  {
    id: 'size_spacing',
    titleKey: 'page.size_spacing',
    iconPath: mdiResize,
    descriptionKey: 'page.size_spacing.description',
    headings: [
      {
        key: 'heading_card_size',
        // Month's Card Height is both forms' until the Narrow Month's own is set, below.
        helperKeyByView: { month: 'heading_card_size.month_note' },
        extras: ['own-rows'],
        fields: [
          // The whole card's height, in every layout.
          ['layout:height_mode', E],
          ['layout:fixed_height', withMode('layout:height_mode')],
          ['layout:maximum_height', withMode('layout:height_mode')],
          // The events area's own pair, which Card Height replaced, drawn only where a card holds
          // one.
          ['layout:height', 'kept'],
          ['layout:max_height', 'kept'],
          // Grid's height, set per hour, beside the Card Height a fixed one fits it into.
          ['layout:time_grid.hour_height', A],
          ['layout:additional_card_spacing', A],
        ],
      },
      {
        // A List card's height while it is compact, which takes Card Height while unset.
        key: 'heading_compact_card',
        fields: [
          ['layout:compact_card_height', A],
          ['layout:compact_card_max_height', A],
        ],
      },
      {
        // Month's narrow form, which takes Card Height while these are unset.
        key: 'heading_narrow_month',
        fields: [
          ['layout:month.narrow_card_height', A],
          ['layout:month.narrow_card_max_height', A],
        ],
      },
      {
        // The room between and inside a day's events. Month draws them only in the Day List and the
        // Day Panel, never in its weeks, so its heading says so.
        key: 'heading_event_rows',
        keyByView: { month: 'heading_day_list_panel' },
        namesDayList: true,
        fields: [
          ['layout:event_gap', A],
          ['layout:event_spacing', A],
        ],
      },
      {
        // Grid's hour labels: the time axis beside the days, sized as the card is.
        key: 'heading_hour_labels',
        fields: [
          ['layout:time_grid.axis_width', A],
          ['layout:time_grid.show_axis_labels', A],
          ['layout:time_grid.axis_label_minutes', A],
        ],
      },
      {
        // How the card fits a narrow width: Columns and Grid give up days, fall back to List or
        // keep their days narrower, and Month draws the Narrow Month below its Minimum Day Width,
        // so Month's title names the choice between its two forms. The fit summary and each
        // layout's width table follow the page's headings.
        key: 'heading_narrow_cards',
        keyByView: { month: 'heading_month_forms' },
        fields: [
          ['layout:column.arrange', A],
          ['layout:narrow_fit', E],
          ['layout:column.min_days_to_show', withMode('layout:narrow_fit')],
          ['layout:time_grid.min_days_to_show', withMode('layout:narrow_fit')],
          ['layout:column.min_day_width', A],
          ['layout:time_grid.min_day_width', A],
          // Lanes, once a layout has them: no narrower than this each, or Grid's day goes and
          // List's lanes scroll or give way to the plain list, as the next field says.
          ['layout:min_lane_width', A],
          ['layout:lanes_fallback', A],
          ['layout:month.min_day_width', A],
        ],
      },
      {
        key: 'heading_between_days',
        fields: [
          ['layout:day_spacing', A],
          ['separators:day_spacing', A],
          ['separators:day_separator_width', A],
          ['separators:day_separator_color', A],
          // What names a week or a month, then the line after it, which the week's dates bring along.
          ['separators:week_separator_label', A],
          ['separators:week_separator_width', A],
          ['separators:week_separator_color', A],
          ['separators:month_separator_label', A],
          ['separators:month_separator_width', A],
          ['separators:month_separator_color', A],
          ['separators:month_separator_label_color', A],
          ['separators:month_separator_label_font_size', A],
        ],
      },
      {
        // The line between two lanes, in List and Columns, once the layout draws lanes.
        key: 'heading_between_lanes',
        fields: [
          ['separators:lane_separator_width', A],
          ['separators:lane_separator_color', A],
        ],
      },
      {
        key: 'heading_across_the_grid',
        fields: [
          // How often a line is drawn first, then how each looks.
          ['layout:time_grid.slot_minutes', A],
          ['separators:time_grid.hour_line_width', A],
          ['separators:time_grid.hour_line_color', A],
          ['separators:time_grid.allday_band_line_width', A],
          ['separators:time_grid.allday_band_line_color', A],
        ],
      },
    ],
  },
  {
    // Each layout's own weather, stored in its block, and the one entity every layout draws from,
    // at home on Events, Weather & Language and copied here, where choosing it also turns this
    // layout's forecast on. Layout Defaults has no Weather: no forecast setting has a top level.
    id: 'weather',
    titleKey: 'panel.weather',
    iconPath: mdiWeatherPartlyCloudy,
    noteKeyByView: { month: 'page.month_weather.note' },
    descriptionKey: 'panel.weather.description',
    headings: [
      {
        key: 'heading.forecast',
        fields: [
          [WEATHER_ENTITY, 'copy'],
          [`${W}position`, E],
        ],
      },
      {
        key: 'weather.date',
        helperKey: 'weather.date.helper',
        fields: [
          [`${W}date.show_conditions`, E],
          [`${W}date.show_high_temp`, E],
          [`${W}date.show_low_temp`, E],
          [`${W}date.show_uv_index`, E],
          [`${W}date.uv_index_threshold`, withMode(`${W}date.show_uv_index`)],
          [`${W}date.icon_size`, A],
          [`${W}date.font_size`, A],
          [`${W}date.color`, A],
        ],
      },
      {
        // Month draws the forecast beside events in the Day List and the Day Panel alone, so its
        // title names those, and its settings leave out the marker that says the same.
        key: 'weather.event',
        keyByView: { month: 'heading_day_list_panel' },
        namesDayList: true,
        helperKey: 'weather.event.helper',
        fields: [
          [`${W}event.show_conditions`, E],
          [`${W}event.show_temp`, E],
          [`${W}event.show_uv_index`, E],
          [`${W}event.uv_index_threshold`, withMode(`${W}event.show_uv_index`)],
          [`${W}event.daily_forecast_fallback`, E],
          // Where the parts above go, before how they look (List only).
          [`${W}event.own_line`, A],
          [`${W}event.icon_size`, A],
          [`${W}event.font_size`, A],
          [`${W}event.color`, A],
          [`${W}event.max_lines`, A],
        ],
      },
    ],
  },
  {
    // The card's to-do settings, reached from Layouts: how the sidebar starts, where the To-dos
    // view is offered, how the sidebar and rail look, how to-dos show on calendar days, and who
    // may change them. Only the rail's look and the lock apply to a card with lists alone.
    id: 'todos',
    titleKey: 'page.todos',
    iconPath: mdiCheckboxMultipleMarkedOutline,
    descriptionKey: 'page.todos.description',
    headings: [
      {
        // How the sidebar starts, the one decision every wide card with a calendar needs, then what
        // it starts on, whether its lists can be shown one at a time, and how many rows each keeps,
        // refinements most cards leave, then the toolbar's button that lets each viewer change it,
        // which is the toolbar's.
        key: 'heading.todos_sidebar',
        fields: [
          ['card:todos.sidebar', E],
          ['card:todos.sidebar_mode', A],
          ['card:todos.sidebar_list_switcher', A],
          ['card:todos.sidebar_min_rows', A],
          ['card:toolbar.todos', 'reference'],
        ],
      },
      {
        // The other surface beside the calendar, after the sidebar that sits beside it: where the
        // view that takes the calendar's place is offered, which most cards leave on the card.
        // Under Full Size Only, the line leading to what full size opens with.
        key: 'heading.todos_view',
        extras: ['todos-full-size-link'],
        // Then what the view draws of a to-do, its notes (backlog item 720), which most cards keep.
        fields: [
          ['card:todos.view_in', A],
          // How many to-dos each list shows under All (#1352), before how a list's own page sorts.
          ['card:todos.all_min_rows', A],
          ['card:todos.default_sort', A],
          ['card:todos.show_notes', A],
        ],
      },
      {
        // How the sidebar and the rail look (backlog item 605): the density that sets every size,
        // then the three kinds of text it holds, coarse to fine, each size before its color, and
        // last the row, which a set height takes out of the density's fitting. Most cards keep
        // the density's own, so every one is added rather than shown. After To-dos View, whose rail
        // it styles as well as the sidebar.
        key: 'heading.todos_text_spacing',
        fields: [
          ['card:todos.sidebar_width', A],
          ['card:todos.sidebar_density', A],
          ['card:todos.sidebar_list_name_font_size', A],
          ['card:todos.sidebar_list_name_color', A],
          ['card:todos.sidebar_todo_font_size', A],
          ['card:todos.sidebar_todo_color', A],
          ['card:todos.sidebar_secondary_font_size', A],
          ['card:todos.sidebar_secondary_color', A],
          ['card:todos.sidebar_row_height', A],
        ],
      },
      {
        // It acts on the calendar's days alone.
        key: 'heading.todos_in_calendar',
        fields: [['card:todos.show_completed', E]],
      },
      {
        // The wall tablet's lock, where people setting up to-dos look for it.
        key: 'heading.todos_changing',
        fields: [
          ['card:todos.allow_edit', E],
          ['card:todos.allow_delete', E],
        ],
      },
    ],
  },
  {
    id: 'taps_refresh',
    titleKey: 'page.taps_refresh',
    iconPath: mdiGestureTapButton,
    noteKey: 'page.taps_refresh.note',
    descriptionKey: 'page.taps_refresh.description',
    headings: [
      {
        key: 'heading.taps',
        // While a tap or a hold opens the card full size, a line leads to what it opens with.
        extras: ['full-size-link'],
        fields: [
          ['actions:tap_action', E],
          ['actions:hold_action', A],
          ['actions:day_tap_action', E],
          ['actions:event_tap_action', E],
          ['actions:event_hold_action', A],
          ['actions:open_links', A],
          ['actions:allow_event_edit', E],
          ['actions:allow_event_delete', E],
          // On a card with to-do lists, their counterparts for to-dos, at home on the To-dos page:
          // they mirror the two above (spec §18.4).
          ['card:todos.allow_edit', 'reference'],
          ['card:todos.allow_delete', 'reference'],
          // Then how the card answers a pointer and a press, whatever either opens: after what a
          // press does, since both only show that it was heard.
          ['actions:hover_highlight', A],
          ['actions:press_animation', A],
          // Finest last: not what a press opens or what it may change, but how a time moves in the
          // forms it opens, an event's and a to-do's.
          ['actions:minute_step', A],
        ],
      },
      {
        // After what a press does, what happens once nobody presses any more. On Which Devices is
        // always drawn once there are minutes, since nothing returns until it is answered.
        key: 'heading.idle_return',
        fields: [
          ['actions:idle_return.minutes', A],
          ['actions:idle_return.to', A],
          ['actions:idle_return.devices', E],
        ],
      },
      {
        key: 'heading.refresh',
        fields: [
          ['actions:refresh_interval', A],
          ['actions:refresh_on_navigate', A],
        ],
      },
    ],
  },
  {
    // What a narrow card opens in, a row of its own under Layouts: the layout, then its mode there
    // and the width that makes a card a narrow one, both only once a layout is picked.
    // What the card opens in, wide and narrow, then what viewers can switch to from there.
    id: 'start',
    titleKey: 'page.start',
    iconPath: mdiMonitorCellphone,
    descriptionKey: 'page.start.description',
    headings: [
      {
        key: 'heading.wide_cards',
        helperKey: 'heading.wide_cards.helper',
        extras: ['start-modes'],
        fields: [['card:starting_layout', E]],
      },
      {
        key: 'heading.narrow_cards',
        helperKey: 'heading.narrow_cards.helper',
        extras: ['start-widths'],
        fields: [
          ['card:narrow.view', E],
          ['card:narrow.mode', E],
          ['card:narrow.below', E],
        ],
      },
      {
        key: 'heading.switching',
        fields: [['card:toolbar.view_switcher_layouts', E]],
        crossLink: {
          page: 'card_header',
          heading: 'heading_toolbar',
          textKey: 'heading.switching.toolbar',
        },
      },
    ],
  },
  {
    // Year, a row of its own under Layouts. It takes little of what the other layouts do, so it has one
    // page, in the order of what decides whether a year is worth opening: whose, how, how much.
    id: 'year',
    titleKey: 'page.year',
    iconPath: mdiCalendarMultipleCheck,
    descriptionKey: 'page.year.description',
    noteKey: 'page.year.note',
    headings: [
      { key: 'heading.year_shows', fields: [['card:year.sources', E]] },
      {
        key: 'heading.year_opens',
        extras: ['other-starts'],
        fields: [
          ['card:year.start', E],
          ['card:year.modes', A],
          // What one mode has of its own, in the modes' order.
          ['card:year.scrolling', A],
          ['card:year.months', A],
          ['card:year.start_month', E],
        ],
      },
      { key: 'heading.year_trips', fields: [['card:year.max_rows', A]] },
      {
        key: 'heading.year_countdown',
        helperKey: 'heading.year_countdown.helper',
        fields: [
          ['card:year.countdown', A],
          ['card:year.countdown_allday', A],
        ],
      },
    ],
  },
  {
    // What the card opens full size with, a section of the overview of its own: what it opens in,
    // how many days and what a tap on one does, each always drawn, since each has a value of its own
    // there (`config/overlay.ts` › `overlayConfig`). Then its toolbar, drawn as the card's own is on Card & Header, its
    // Sidebar Button included, but without Open Full Size, which the full-size card never draws,
    // and without its own buttons, which stay YAML's. Then whatever else `overlay:` holds, which is
    // YAML's.
    id: 'full_size',
    titleKey: 'page.full_size',
    iconPath: mdiFullscreen,
    noteKey: 'page.full_size.note',
    descriptionKey: 'page.full_size.description',
    headings: [
      {
        key: 'heading.full_size_opens',
        fields: [
          ['actions:overlay.view', E],
          ['actions:overlay.mode', E],
          ['actions:overlay.modes', A],
          ['actions:overlay.days_to_show', E],
          ['actions:overlay.day_tap_action', E],
          ['actions:overlay.size', A],
        ],
      },
      {
        key: 'heading_toolbar',
        fields: [
          ['actions:overlay.toolbar.show', E],
          // Its Sidebar Button on a card with lists, leading the chips as the card's own does.
          ['actions:overlay.toolbar.todos', CONTROL],
          ['actions:overlay.toolbar.add_event', CONTROL],
          ['actions:overlay.toolbar.view_switcher', CONTROL],
          ['actions:overlay.toolbar.mode_button', CONTROL],
          ['actions:overlay.toolbar.legend', CONTROL],
          ['actions:overlay.toolbar.reset', CONTROL],
          ['actions:overlay.toolbar.refresh', CONTROL],
          ['actions:overlay.toolbar.search', CONTROL],
          ['actions:overlay.toolbar.navigation', CONTROL],
          [
            'actions:overlay.toolbar.view_switcher_layouts',
            { qualifies: 'actions:overlay.toolbar.view_switcher' },
          ],
          // Where the To-dos view is offered, the card's own setting, beside the switcher's To-dos
          // it decides while this switcher writes no list: on a card with lists and a calendar.
          ['card:todos.view_in', 'reference'],
          ['actions:overlay.toolbar.size', A],
        ],
        referenceLabelKeys: { 'card:todos.view_in': 'heading.todos_view' },
      },
      {
        key: 'heading.full_size_more',
        helperKey: 'heading.full_size_more.helper',
        extras: ['full-size-lines'],
        fields: [],
      },
    ],
  },
];

/** The overview's Calendars block: the calendar list (`views/calendars.ts`). */
export const CALENDARS_BLOCK = { titleKey: 'panel.profiles' } as const;

/** A calendar entry's page. */
export const ENTRY_GROUPS: ReadonlyArray<HeadingDef> = [
  {
    key: 'heading.name_and_look',
    // Label & Color by Words, after the calendar's own look: what changes it for some events.
    extras: ['rules'],
    // In a list's page's order: its name, then its color. Its chip, its lane and who sees it are
    // its profile's, on the profile's page (DESIGN A28).
    fields: [
      ['calendar:name', E],
      ['calendar:accent_color_mode', E],
      ['calendar:accent_color', withMode('calendar:accent_color_mode')],
      // Whether the profile's avatar leads its titles, before its own label.
      ['calendar:show_avatar', E],
      ['calendar:label_type', E],
      ['calendar:label_icon_source', withMode('calendar:label_type')],
      ['calendar:label_image_source', withMode('calendar:label_type')],
      ['calendar:label', withMode('calendar:label_type')],
      ['calendar:label_icon_color', A],
      // After the label's color, as the other setting of what the label draws: how tall its picture.
      ['calendar:label_image_size', A],
      ['calendar:color', A],
      ['calendar:text_scale', A],
      // Whether its all-day events draw as events in Month, or shade their days.
      ['calendar:day_tint', A],
      // Last of how its events look: whether everyone who sees them reads their titles at all.
      ['calendar:private', A],
    ],
  },
  {
    // The page title's own words, so one key serves both.
    key: 'page.which_events',
    extras: ['split'],
    fields: [
      ['calendar:days_of_week', A],
      ['calendar:event_type', A],
      ['calendar:starts_after', A],
      ['calendar:starts_before', A],
      ['calendar:allday_expires_at', A],
      ['calendar:filter_field', withMode(['calendar:blocklist', 'calendar:allowlist'])],
      ['calendar:filter_match', withMode(['calendar:blocklist', 'calendar:allowlist'])],
      ['calendar:blocklist', A],
      ['calendar:allowlist', A],
      ['calendar:compact_events_to_show', A],
    ],
  },
  {
    key: 'heading_replace',
    fields: [
      ['calendar:replace_field', member('replace')],
      ['calendar:replace_pattern', member('replace')],
      ['calendar:replace_with', member('replace')],
    ],
  },
  {
    key: 'heading_age',
    fields: [
      ['calendar:year_pattern_mode', E],
      ['calendar:year_pattern', withMode('calendar:year_pattern_mode')],
      ['calendar:year_field', A],
    ],
  },
  {
    key: 'heading_multiday',
    fields: [
      ['calendar:split_multiday_events', A],
      ['calendar:multiday_banners', A],
    ],
  },
  {
    key: 'heading_details',
    fields: [
      ['calendar:show_time', A],
      ['calendar:show_location', A],
      ['calendar:location_icon', A],
      ['calendar:show_description', A],
      // The countdown and what it does, then time left, which takes its place while an event
      // runs, in the order the card's Visible Event Parts and Countdown & Progress keep them.
      // Before the weather, which stays last for the reason the schema gives.
      ['calendar:show_countdown', A],
      ['calendar:countdown_max_days', A],
      ['calendar:show_countdown_allday', A],
      ['calendar:countdown_exact_days', A],
      ['calendar:show_time_left', A],
      ['calendar:show_weather', A],
    ],
  },
];

/**
 * A to-do list's page (spec §18.2), in a calendar's page's order: its name, then its color, drawn on
 * every list's page since every list has one, then its label as a calendar's page offers one, the
 * fields its shape calls for (`schemas/todo-list.ts` › `todoListSchemaFor`); then whether it leaves
 * the card while it holds no open to-do (#1365), and whether its dated to-dos appear on calendar
 * days, which a card with lists alone withholds; then what the list can do, which no setting here
 * changes, so it holds facts rather than fields. Its lane and who sees it are its profile's, on the
 * profile's page, and no calendar is linked any more (DESIGN A28).
 */
export const TODO_LIST_GROUPS: ReadonlyArray<HeadingDef> = [
  {
    // A calendar's heading for the same question, since a list's label now joins its color.
    key: 'heading.name_and_look',
    // The label after the color, in the calendar page's order: its shape, where it comes from,
    // the value, an icon's color.
    fields: [
      ['todo_list:name', E],
      ['todo_list:color', E],
      ['todo_list:show_avatar', E],
      ['todo_list:label_type', E],
      ['todo_list:label_icon_source', withMode('todo_list:label_type')],
      ['todo_list:label_image_source', withMode('todo_list:label_type')],
      ['todo_list:label', withMode('todo_list:label_type')],
      ['todo_list:label_icon_color', A],
      ['todo_list:text_scale', A],
    ],
  },
  {
    key: 'heading.where_it_appears',
    // Whether the list shows at all while empty before where its dated to-dos show (#1365): the
    // wider question first, as the page orders its headings. Added, as most lists never set it.
    fields: [
      ['todo_list:hide_when_empty', A],
      ['todo_list:show_in_calendar', E],
    ],
  },
  { key: 'heading.what_list_can_do', fields: [], extras: ['todo-facts'] },
];

/**
 * A to-do list's page as search finds it: by the list's name, and by the words on this key, which
 * names the page in the result's trail.
 */
export const TODO_LIST_PAGE = { titleKey: 'todo_list.page' } as const;

/**
 * Families: fields that mean little alone, offered, added and removed as one. A family's
 * heading is the heading keyed by its title.
 */
export const FAMILIES: Readonly<Record<FamilyId, { titleKey: string; helperKey?: string }>> = {
  compact_mode: { titleKey: 'compact_mode', helperKey: 'compact_mode.helper' },
  past_days: { titleKey: 'past_days', helperKey: 'past_days.helper' },
  weekend_colors: { titleKey: 'weekend_colors', helperKey: 'weekend_colors.helper' },
  replace: { titleKey: 'heading_replace' },
};

type Placement = {
  readonly page: PageId | 'overview' | 'entry' | 'todo_list';
  readonly heading: number;
};

let placements: ReadonlyMap<FieldId, Placement> | undefined;

/**
 * Where a field is drawn: its page, or the overview, a calendar entry's page or a to-do list's,
 * and the index of its heading there. The overview has one run, heading 0.
 *
 * @param id - Field id
 * @returns The placement, or `undefined` for an id the registry does not place
 */
export function placementOf(id: FieldId): Placement | undefined {
  return placed().get(id);
}

/** Every field some page draws, with its home, in the registry's order. */
export function placed(): ReadonlyMap<FieldId, Placement> {
  if (!placements) {
    const map = new Map<FieldId, Placement>();
    // A copy or a reference draws a setting placed elsewhere, so neither is a placement.
    const place = (fields: HeadingDef['fields'], at: Placement): void => {
      for (const [field, appearance] of fields) {
        if (!isBorrowed(appearance) && !map.has(field)) map.set(field, at);
      }
    };
    for (const page of PAGES) {
      page.headings.forEach((heading, index) =>
        place(heading.fields, { page: page.id, heading: index }),
      );
    }
    ENTRY_GROUPS.forEach((heading, index) =>
      place(heading.fields, { page: 'entry', heading: index }),
    );
    TODO_LIST_GROUPS.forEach((heading, index) =>
      place(heading.fields, { page: 'todo_list', heading: index }),
    );
    placements = map;
  }
  return placements;
}

/**
 * Whether a field reads and writes the same in every scope: no per-layout copy, and offered in
 * every layout.
 *
 * @param id - Field id
 * @returns `true` when switching the scope changes nothing about it
 */
function sameInEveryScope(id: FieldId): boolean {
  const { scope, dataPath, name } = parseFieldId(id);
  // A nested field stays where its path puts it; inside a view block, or a layout group such as
  // `weather:`, it is that layout's own.
  if (dataPath.length > 0) return !isLayoutCopyPath(dataPath);
  if (scope === 'button') return true;
  if (scope === 'calendar') return entityConfigKeys(name).every((key) => !entityScopeFor(key));

  return configKeysForField(name).every((key) =>
    VIEWS.every((view) => destination(key, view) === undefined && appliesToView(key, view)),
  );
}

/**
 * Whether a page applies to the whole card, so it says "Applies to the whole card." where other
 * pages show the scope. Derived from `routing.ts` › `destination` and the layouts that offer
 * each field, never declared: Card & Header qualifies because no field there has a
 * layout copy or is missing from a layout, and Taps & Refresh does not because Grid has no Open
 * Links. A field that later gains a layout copy changes the answer by itself.
 *
 * @param page - A section page, or a calendar entry's groups as `{ headings: ENTRY_GROUPS }`
 * @returns `true` when the scope cannot change anything on it
 */
export function isWholeCard(page: { readonly headings: ReadonlyArray<HeadingDef> }): boolean {
  return page.headings.every((heading) =>
    heading.fields.every(([id, appearance]) => isBorrowed(appearance) || sameInEveryScope(id)),
  );
}

/**
 * The pages under Whole Card on the overview: one value for the whole card, edited outside any
 * layout. Declared, not derived: Taps & Refresh holds Open Links, which Grid draws nothing for, and
 * is the whole card's all the same; such a setting says where it does not apply instead
 * (`plan.ts` › `stateOf`).
 */
export const WHOLE_CARD_PAGES: ReadonlySet<PageId> = new Set([
  'card_header',
  'events_weather_language',
  'taps_refresh',
]);

/**
 * The page under Full Size on the overview: what the card opens full size with, one value for the
 * whole card, written under `overlay:`.
 */
export const FULL_SIZE_PAGES: ReadonlySet<PageId> = new Set(['full_size']);

/**
 * The To-dos page: the card's to-do settings, one value for the whole card, on a card with lists
 * (`todos.ts` › `todosApply`). It opens from Layouts, beside the starting choice where offered,
 * but its settings remain shared rather than stored for a layout.
 */
export const TODO_PAGES: ReadonlySet<PageId> = new Set(['todos']);

/**
 * The page of what the card opens in and what viewers can switch to, one value for the whole card. It
 * opens from Opening & Switching, beside Full Size.
 */
export const START_PAGES: ReadonlySet<PageId> = new Set(['start']);

/** Year's page, whose settings have one value for the whole card. It opens from Layouts. */
export const YEAR_PAGES: ReadonlySet<PageId> = new Set(['year']);

/**
 * Whether a page edits outside any layout: a Whole Card page, Full Size, Start & Layout Switcher, Year or To-dos. Such a page
 * edits in the shared scope, and Back takes it to the overview.
 *
 * @param page - A page
 * @returns `true` for a page no layout owns
 */
export function isUnscopedPage(page: PageId): boolean {
  return [WHOLE_CARD_PAGES, FULL_SIZE_PAGES, START_PAGES, YEAR_PAGES, TODO_PAGES].some((pages) =>
    pages.has(page),
  );
}

/**
 * The pages the overview lists under Whole Card, in the registry's order.
 *
 * @returns The pages, in the registry's order
 */
export function wholeCardPages(): ReadonlyArray<PageDef> {
  return PAGES.filter((page) => WHOLE_CARD_PAGES.has(page.id));
}

/**
 * Where a card's setting is found from the overview: its section, the layout whose page it is on, and
 * its page, as the string keys of their names. A setting on no page has none.
 *
 * @param id - Field id
 * @param layout - The key of the name of the layout it is written for, for a page each layout has
 * @returns The keys, outermost first
 */
export function editorPageOf(id: FieldId, layout?: string): ReadonlyArray<string> {
  const page = placementOf(id)?.page;
  return page === undefined || page === 'overview' ? [] : wayTo(page as PageId, layout);
}

/**
 * The way to a page from the overview, as string keys.
 *
 * @param id - The page
 * @param layout - The key of the layout's name, for a page each layout has
 * @returns The keys, outermost first
 */
export function wayTo(id: PageId, layout?: string): ReadonlyArray<string> {
  const page = PAGES.find((each) => each.id === id);
  if (page === undefined) return [];
  if (WHOLE_CARD_PAGES.has(page.id)) return ['overview.whole_card', page.titleKey];
  if (FULL_SIZE_PAGES.has(page.id) || START_PAGES.has(page.id)) {
    return ['overview.opening', page.titleKey];
  }
  return [
    'overview.layouts',
    ...(layout === undefined || isUnscopedPage(page.id) ? [] : [layout]),
    page.titleKey,
  ];
}

/** The topics every layout's page lists, in order: every page no layout leaves out. */
export const TOPIC_PAGES: ReadonlyArray<PageDef> = PAGES.filter((page) => !isUnscopedPage(page.id));

/**
 * Whether a card field keeps no copy per layout: one value whichever layout's page draws it. Unlike
 * `isWholeCard`, a field some layout ignores still counts, as Today's Weekday Color does for Month.
 *
 * @param id - Field id
 * @returns `true` for a whole-card setting
 */
export function keepsNoLayoutCopy(id: FieldId): boolean {
  const { scope, dataPath, name } = parseFieldId(id);
  if (scope === 'calendar' || scope === 'button') return false;
  if (dataPath.length > 0) return !isLayoutCopyPath(dataPath);
  return configKeysForField(name).every((key) =>
    VIEWS.every((view) => destination(key, view) === undefined),
  );
}

/**
 * The topics a scope's page lists, in order: every topic for a layout, and for Layout Defaults
 * each topic holding a setting with a top level. Weather holds none there: each layout's forecast
 * is its own, and the entity every layout shares is the whole card's.
 *
 * @param scope - A layout, or `shared` for Layout Defaults
 * @returns The topics
 */
export function topicsFor(scope: Scope): ReadonlyArray<PageDef> {
  return scope === 'shared' ? TOPIC_PAGES.filter((page) => page.id !== 'weather') : TOPIC_PAGES;
}
