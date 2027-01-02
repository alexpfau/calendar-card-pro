/**
 * The page registry against the builders, in both directions.
 *
 * `pages.ts` is a list beside the code, which is exactly what drifts (AGENTS.md, _Proximity is
 * not reach_). So nothing here walks the registry to find out what exists: every panel is built
 * under every workspace over the whole gate corpus, every calendar entry state and the toolbar
 * button schema with it, and the leaves walked here are the denominator. Every one of them must
 * be placed exactly once, and every placed id must be built somewhere. A field added to a
 * builder, a registry line deleted, an id placed twice and a gate the corpus no longer opens
 * each fail one of the first three tests. Where each id goes is pinned too, by value, against
 * the approved page map typed out below: the reconciliations above cannot see two fields trade
 * places, since every count still agrees.
 */

import { describe, expect, it } from 'vitest';

import { type FieldId, entrySchema, fieldId, schemaCtx } from '../src/rendering/editor/field-index';
import * as Filter from '../src/rendering/editor/filter';
import { ENTRY_GATES, GATES, type Gate, corpus } from '../src/rendering/editor/gates';
import type { HaFormSchema } from '../src/rendering/editor/ha-form';
import {
  type Appearance,
  ENTRY_GROUPS,
  FAMILIES,
  type FamilyId,
  type HeadingDef,
  PAGES,
  TODO_LIST_GROUPS,
  TODO_ONLY_COPIES,
  TODO_PAGES,
  WHOLE_CARD_PAGES,
  isBorrowed,
  isUnscopedPage,
  isWholeCard,
  keepsNoLayoutCopy,
  placementOf,
} from '../src/rendering/editor/pages';
import { PANELS, walkSchema } from '../src/rendering/editor/panels';
import { buildToolbarButtonSchema } from '../src/rendering/editor/schemas/card';
import { buildTodoListSchema } from '../src/rendering/editor/schemas/todo-list';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { isTodoField, todosApply } from '../src/rendering/editor/todos';
import { type EditorWorkspace, WORKSPACES } from '../src/rendering/editor/workspace';

/** Every leaf the builders build, by id: the workspaces it is built in, and its nodes. */
interface Built {
  workspaces: Set<EditorWorkspace>;
  nodes: HaFormSchema[];
}

/**
 * Walks a built schema's leaves into the map.
 *
 * @param into - Map being filled
 * @param scope - Id scope
 * @param schema - Built schema
 * @param workspace - Workspace it was built for
 */
function walkInto(
  into: Map<FieldId, Built>,
  scope: string,
  schema: ReadonlyArray<HaFormSchema>,
  workspace: EditorWorkspace,
): void {
  for (const { node, dataPath } of walkSchema(schema)) {
    if (!('selector' in node)) continue;
    const id = fieldId(scope, dataPath, node.name);
    const known = into.get(id) ?? { workspaces: new Set(), nodes: [] };
    known.workspaces.add(workspace);
    known.nodes.push(node);
    into.set(id, known);
  }
}

const STATES = corpus();

const BUILT = (() => {
  const built = new Map<FieldId, Built>();
  for (const workspace of WORKSPACES) {
    for (const state of STATES.filter((candidate) => candidate.workspace === workspace)) {
      const ctx = schemaCtx(state.config, workspace, 'en');
      for (const panel of PANELS) {
        walkInto(
          built,
          panel.id,
          Filter.withholdInertFields(panel.build(ctx), workspace),
          workspace,
        );
      }
      for (const entry of state.config.entities ?? []) {
        walkInto(built, 'calendar', entrySchema(entry, ctx), workspace);
      }
      // A list's page, on a card with lists (spec §18.2).
      if (todosApply(state.config)) {
        walkInto(built, 'todo_list', buildTodoListSchema(), workspace);
      }
    }
    walkInto(built, 'button', buildToolbarButtonSchema(), workspace);
  }
  return built;
})();

/** Every entry in the registry, in order, with where it sits: placements, copies and references. */
const ENTRIES: ReadonlyArray<{
  id: FieldId;
  appearance: Appearance;
  page: string;
  heading: HeadingDef | undefined;
}> = [
  ...PAGES.flatMap((page) =>
    page.headings.flatMap((heading) =>
      heading.fields.map(([id, appearance]) => ({ id, appearance, page: page.id, heading })),
    ),
  ),
  ...ENTRY_GROUPS.flatMap((heading) =>
    heading.fields.map(([id, appearance]) => ({ id, appearance, page: 'entry', heading })),
  ),
  ...TODO_LIST_GROUPS.flatMap((heading) =>
    heading.fields.map(([id, appearance]) => ({ id, appearance, page: 'todo_list', heading })),
  ),
];

/** Every placement in the registry: where a setting lives, never a copy or a reference. */
const PLACED = ENTRIES.filter(({ appearance }) => !isBorrowed(appearance));

/** Every copy and reference: a whole-card setting drawn on a topic, at home elsewhere. */
const BORROWED = ENTRIES.filter(({ appearance }) => isBorrowed(appearance));

/**
 * The controls a mode value waits on.
 *
 * @param appearance - Appearance
 * @returns The controls, or none for anything but a mode value
 */
function modeControls(appearance: Appearance): ReadonlyArray<FieldId> {
  if (typeof appearance !== 'object' || !('with' in appearance)) return [];
  return typeof appearance.with === 'string' ? [appearance.with] : appearance.with;
}

/**
 * The family a placement belongs to.
 *
 * @param appearance - Appearance
 * @returns The family, or `undefined`
 */
function familyOf(appearance: Appearance): FamilyId | undefined {
  return typeof appearance === 'object' && 'family' in appearance ? appearance.family : undefined;
}

/**
 * The approved page map, heading by heading: page, heading, family, and each field in order
 * with its marker (E essential, A Add, W a mode value, F a family member, B a toolbar button's
 * row, P an event part's chip, T a toolbar control's chip, Q a toolbar control's qualifier line,
 * R a radio group drawn with no head row: Start Date's) and the workspaces that offer it (S All Layouts, L
 * List, C Columns, G Grid, M Month; none means all five). Typed out from the approved map, never read from
 * `pages.ts`, so a field moved to another page, heading or marker fails here even where every
 * count still agrees. The overview edits no field of the registry's: Card Displays is its own.
 */
const APPROVED_MAP: ReadonlyArray<
  readonly [page: string, heading: string, family: string, fields: ReadonlyArray<string>]
> = [
  // Month's modes, first on the first page, each with what it has of its own.
  [
    'How It Opens',
    'Modes',
    '',
    [
      'layout:list.start E L',
      'layout:list.modes A L',
      'layout:list.lines A L',
      'layout:time_grid.start E G',
      'layout:time_grid.modes A G',
      'layout:month.start E M',
      'layout:month.modes A M',
      'layout:month.weeks A M',
    ],
  ],
  // How wide a column of Column List is.
  ['How It Opens', 'Column List', '', ['layout:list.column_width A L']],
  // Start Date's home is Events, Weather & Language; its copy here is in BORROWED_MAP.
  ['How It Opens', 'Date Range', '', ['content:days_to_show E SLCG', 'layout:scroll A SLCM']],
  // Grid's hours bound which events it draws, as the dates do.
  [
    'How It Opens',
    'Hours',
    '',
    [
      'layout:time_grid.start_time E G',
      'layout:time_grid.end_time E G',
      // Then whether the rest of the day is a scroll away (backlog item 1051).
      'layout:time_grid.scroll A G',
      // Then when it goes on to the next day, which its last hour may say.
      'layout:next_day_mode A G',
      'layout:next_day_time W G',
    ],
  ],
  // Whether the days have lanes, whether viewers may change that, and what names them.
  [
    'How It Opens',
    'Calendars Side by Side',
    '',
    [
      'layout:lanes E SLCG',
      'layout:time_grid.lanes_switch A G',
      'layout:time_grid.lane_headers A G',
    ],
  ],
  [
    'Which Events',
    'Selection & Order',
    '',
    [
      'content:filter_duplicates_mode A',
      'content:duplicate_accent_color A',
      'content:event_order A L',
      'content:skip_first_events A L',
    ],
  ],
  [
    'Which Events',
    'Past Events',
    '',
    ['content:show_past_events E', 'events:past_event_opacity A'],
  ],
  [
    'Which Events',
    'All-Day & Multi-Day',
    '',
    [
      'content:split_multiday_events A SLC',
      'content:multiday_banners A SGM',
      'layout:time_grid.allday_band_max_rows A G',
    ],
  ],
  [
    'Which Events',
    'Empty Days',
    '',
    [
      'content:show_empty_days E SLCG',
      'content:show_empty_today E SLCG',
      'content:empty_day_text E SLC',
      'content:empty_day_color A SLC',
    ],
  ],
  [
    'Which Events',
    'Compact Mode',
    'compact_mode',
    [
      'content:compact_days_to_show F L',
      'content:compact_events_to_show F L',
      'content:compact_events_complete_days F L',
    ],
  ],
  [
    'Card & Header',
    'General',
    '',
    ['card:title E', 'card:title_font_size A', 'card:title_color A', 'card:background_color A'],
  ],
  [
    'Card & Header',
    'Toolbar',
    '',
    [
      'card:toolbar.show E',
      // On a card with to-do lists alone: the sidebar button leads the toolbar, so its chip leads.
      'card:toolbar.todos T',
      'card:toolbar.add_event T',
      'card:toolbar.view_switcher T',
      'card:toolbar.mode_button T',
      'card:toolbar.legend T',
      'card:toolbar.reset T',
      'card:toolbar.refresh T',
      'card:toolbar.search T',
      'card:toolbar.overlay T',
      'card:toolbar.navigation T',
      'card:toolbar.size A',
    ],
  ],
  [
    'Card & Header',
    'Your Own Buttons',
    '',
    ['button:icon B', 'button:name B', 'button:entity B', 'button:tap_action B'],
  ],
  ['Card & Header', 'Now & Next', '', ['card:now_next A', 'card:now_next_font_size A']],
  // The whole card's answers to a first setup's questions, in the order of the page's name, the
  // card's conventions and its language last.
  [
    'Events, Weather & Language',
    'Which Events',
    '',
    [
      'content:start_date_mode R',
      'content:start_date_fixed W',
      'content:start_date_offset W',
      'content:event_type A',
      'content:hide_when_empty A',
    ],
  ],
  ['Events, Weather & Language', 'Forecast', '', ['weather:weather_entity E']],
  [
    'Events, Weather & Language',
    'Format & Language',
    '',
    [
      'content:first_day_of_week E',
      'content:time_format E',
      'content:secondary_calendar_mode A',
      'content:language_mode A',
    ],
  ],
  [
    'Days',
    'Date',
    '',
    [
      'day_header:date_vertical_alignment A L',
      'day_header:weekday_font_size A',
      'day_header:weekday_color A',
      'day_header:day_font_size A',
      'day_header:day_color A',
      'day_header:show_month E',
      'day_header:month_font_size A',
      'day_header:month_color A',
    ],
  ],
  [
    'Days',
    'Gap & Rule',
    '',
    [
      'day_header:column.day_header_gap A C',
      'day_header:column.day_header_separator_width A C',
      'day_header:column.day_header_separator_color A C',
      'day_header:time_grid.day_header_gap A G',
      'day_header:time_grid.day_header_separator_width A G',
      'day_header:time_grid.day_header_separator_color A G',
    ],
  ],
  [
    'Days',
    'Weeks',
    '',
    [
      'day_header:week_number_mode E',
      'day_header:show_current_week_number E',
      'day_header:week_number_font_size A',
      'day_header:week_number_color A',
      'day_header:week_number_background_color A SLCG',
    ],
  ],
  [
    'Days',
    'Today',
    '',
    [
      'day_header:today_date_scale A SLCG',
      'day_header:today_date_font_weight A',
      'day_header:today_weekday_color A SLCG',
      'day_header:today_day_color A',
      'day_header:today_month_color A',
      'layout:time_grid.today_background_color A G',
      'layout:month.today_background_color A M',
    ],
  ],
  [
    'Days',
    'Today Indicator',
    '',
    [
      'day_header:today_indicator_style E',
      'day_header:today_indicator_icon W SLCG',
      'day_header:today_indicator_custom W SLCG',
      'day_header:today_indicator_color A',
      'day_header:today_indicator_size A SLCG',
      'day_header:today_indicator_position A L',
    ],
  ],
  [
    'Days',
    'Past Days',
    'past_days',
    [
      'day_header:past_date_opacity F',
      'day_header:past_date_scale F SLCG',
      'day_header:past_date_font_weight F',
    ],
  ],
  [
    'Days',
    'Weekend Colors',
    'weekend_colors',
    [
      'day_header:weekend_weekday_color F',
      'day_header:weekend_day_color F',
      'day_header:weekend_month_color F',
      // A background, not the date's color, so no member of the family.
      'layout:weekend_background_color A LC',
      'layout:time_grid.weekend_background_color A G',
      'layout:month.weekend_background_color A M',
    ],
  ],
  [
    'Event Appearance',
    'Visible Event Parts',
    '',
    [
      'events:show_labels P',
      'events:show_time P',
      'events:show_end_time P',
      'events:show_location P',
      'events:show_description P SLCG',
      'events:show_countdown P SLCG',
      'events:show_time_left P SLCG',
      'events:show_progress_bar P SLCG',
      'events:show_duration P',
      'events:show_now_indicator P SLCM',
      'events:time_position A SLC',
    ],
  ],
  [
    'Event Appearance',
    'Event State',
    '',
    ['layout:time_grid.show_now_line A G', 'events:now_color A'],
  ],
  [
    'Event Appearance',
    'Overlapping Events',
    '',
    ['layout:time_grid.overlap_layout A G', 'layout:time_grid.max_simultaneous_events A G'],
  ],
  [
    'Event Appearance',
    'Accent',
    '',
    [
      'events:accent_event_text A',
      'events:accent_color_mode A',
      'events:accent_color W',
      'events:vertical_line_width A',
      'events:day_line_mode A SLC',
      'events:event_background_opacity A',
    ],
  ],
  [
    'Event Appearance',
    'Title',
    '',
    [
      'events:event_font_size A',
      'layout:month.cell_event_font_size A M',
      'events:event_color A',
      'events:title_max_lines A SLCG',
      'events:scroll_long_titles A',
    ],
  ],
  [
    'Event Appearance',
    'Icon & Badge',
    '',
    [
      'events:event_icon_vertical_alignment A SLCG',
      'events:allday_badge_position A SLC',
      'events:allday_badge_style W SLC',
      'events:allday_badge_color_mode W SLC',
      'events:allday_badge_color W SLC',
    ],
  ],
  [
    'Event Appearance',
    'Time',
    '',
    [
      'events:show_single_allday_time A SLCM',
      'events:show_multiday_allday_time A SLC',
      'events:time_two_digit_hours A',
      'events:time_font_size A',
      'layout:month.cell_time_font_size A M',
      'events:time_color A',
      'events:time_icon_size A SLCG',
      'events:time_max_lines A SLC',
    ],
  ],
  [
    'Event Appearance',
    'Location',
    '',
    [
      'events:show_location_allday A SLCM',
      'events:location_country_mode A',
      'events:location_country_pattern W',
      'events:location_font_size A',
      'events:location_color A',
      'events:location_icon_size A',
      'events:location_max_lines A SLCG',
    ],
  ],
  [
    'Event Appearance',
    'Description',
    '',
    [
      'events:show_description_allday A SLC',
      'events:description_font_size A SLCG',
      'events:description_color A SLCG',
      'events:description_icon_size A SLCG',
      'events:description_max_lines A SLCG',
    ],
  ],
  [
    'Event Appearance',
    'Countdown & Progress',
    '',
    [
      'events:countdown_max_days A SLCG',
      'events:show_countdown_allday A SLC',
      'events:countdown_once_per_day A SLC',
      'events:countdown_exact_days A SLCG',
      'events:progress_bar_color A SLCG',
      'events:progress_bar_height A SLCG',
      'events:progress_bar_width A SLCG',
    ],
  ],
  [
    'Size & Spacing',
    'Card Size & Spacing',
    '',
    [
      // The whole card's height, in every layout.
      'layout:height_mode E',
      'layout:fixed_height W',
      'layout:maximum_height W',
      // The events area's own pair, drawn only on a card that holds one, never offered.
      'layout:height K SLCG',
      'layout:max_height K SLCG',
      // Grid's own height, beside the Card Height it fits into.
      'layout:time_grid.hour_height A G',
      'layout:additional_card_spacing A',
    ],
  ],
  // A List card's height while it is compact, which takes Card Height while its own are unset.
  [
    'Size & Spacing',
    'Compact Mode',
    '',
    ['layout:compact_card_height A L', 'layout:compact_card_max_height A L'],
  ],
  // Month's narrow form, which takes Card Height while its own are unset.
  [
    'Size & Spacing',
    'Narrow Month',
    '',
    ['layout:month.narrow_card_height A M', 'layout:month.narrow_card_max_height A M'],
  ],
  // Day List & Day Panel in Month, whose weeks draw neither.
  ['Size & Spacing', 'Event Rows', '', ['layout:event_gap A SLCM', 'layout:event_spacing A SLCM']],
  [
    'Size & Spacing',
    'Hour Labels',
    '',
    [
      'layout:time_grid.axis_width A G',
      'layout:time_grid.show_axis_labels A G',
      'layout:time_grid.axis_label_minutes A G',
    ],
  ],
  // How the card fits a narrow width: Columns' and Grid's one choice and their Down To and Below
  // That, then each layout's Minimum Day Width, Month's among them.
  [
    'Size & Spacing',
    'Narrow Cards',
    '',
    [
      'layout:column.arrange A C',
      'layout:narrow_fit E CG',
      'layout:column.min_days_to_show W C',
      'layout:time_grid.min_days_to_show W G',
      'layout:column.min_day_width A C',
      'layout:time_grid.min_day_width A G',
      'layout:min_lane_width A SLG',
      'layout:lanes_fallback A L',
      'layout:month.min_day_width A M',
    ],
  ],
  [
    'Size & Spacing',
    'Between Days',
    '',
    [
      'layout:day_spacing A SLC',
      'separators:day_spacing A G',
      'separators:day_separator_width A SLCG',
      'separators:day_separator_color A SLCG',
      'separators:week_separator_label A LC',
      'separators:week_separator_width A SLCG',
      'separators:week_separator_color A SLCG',
      'separators:month_separator_label A L',
      'separators:month_separator_width A SLCG',
      'separators:month_separator_color A SLCG',
      'separators:month_separator_label_color A L',
      'separators:month_separator_label_font_size A L',
    ],
  ],
  [
    'Size & Spacing',
    'Between Lanes',
    '',
    ['separators:lane_separator_width A SLC', 'separators:lane_separator_color A SLC'],
  ],
  [
    'Size & Spacing',
    'Across the Grid',
    '',
    [
      'layout:time_grid.slot_minutes A G',
      'separators:time_grid.hour_line_width A G',
      'separators:time_grid.hour_line_color A G',
      'separators:time_grid.allday_band_line_width A G',
      'separators:time_grid.allday_band_line_color A G',
    ],
  ],
  ['Weather', 'Forecast', '', ['weather:weather.position E LCGM']],
  [
    'Weather',
    'In the Day Header',
    '',
    [
      'weather:weather.date.show_conditions E LCG',
      'weather:weather.date.show_high_temp E LCG',
      'weather:weather.date.show_low_temp E LCG',
      'weather:weather.date.show_uv_index E LCG',
      'weather:weather.date.uv_index_threshold W LCG',
      'weather:weather.date.icon_size A LCG',
      'weather:weather.date.font_size A LCG',
      'weather:weather.date.color A LCG',
    ],
  ],
  [
    'Weather',
    'Beside Each Event',
    '',
    [
      'weather:weather.event.show_conditions E LCGM',
      'weather:weather.event.show_temp E LCGM',
      'weather:weather.event.show_uv_index E LCGM',
      'weather:weather.event.uv_index_threshold W LCGM',
      'weather:weather.event.daily_forecast_fallback E LCGM',
      'weather:weather.event.own_line A L',
      'weather:weather.event.icon_size A LCGM',
      'weather:weather.event.font_size A LCGM',
      'weather:weather.event.color A LCGM',
      'weather:weather.event.max_lines A LCG',
    ],
  ],
  // Above Taps & Refresh, as the overview's Whole Card lists it (backlog item 614). On a card with
  // to-do lists alone (spec §18.3): how the sidebar starts, its three refinements,
  // folded until opened; then where the To-dos view is offered, folded too; then the sidebar's and
  // the list rail's density and text (backlog item 605), every one folded; then how to-dos show
  // on calendar days; then the lock. The first three wait on a calendar.
  [
    'To-do',
    'Sidebar',
    '',
    [
      'card:todos.sidebar E',
      'card:todos.sidebar_mode A',
      'card:todos.sidebar_list_switcher A',
      'card:todos.sidebar_min_rows A',
    ],
  ],
  [
    'To-do',
    'To-do View',
    '',
    [
      'card:todos.view_in A',
      'card:todos.all_min_rows A',
      'card:todos.default_sort A',
      'card:todos.show_notes A',
    ],
  ],
  [
    'To-do',
    'Text & Spacing',
    '',
    [
      'card:todos.sidebar_width A',
      'card:todos.sidebar_density A',
      'card:todos.sidebar_list_name_font_size A',
      'card:todos.sidebar_list_name_color A',
      'card:todos.sidebar_todo_font_size A',
      'card:todos.sidebar_todo_color A',
      'card:todos.sidebar_secondary_font_size A',
      'card:todos.sidebar_secondary_color A',
      'card:todos.sidebar_row_height A',
    ],
  ],
  ['To-do', 'In the Calendar', '', ['card:todos.show_completed E']],
  ['To-do', 'Changing To-dos', '', ['card:todos.allow_edit E', 'card:todos.allow_delete E']],
  [
    'Taps & Refresh',
    'Taps',
    '',
    [
      'actions:tap_action E',
      'actions:hold_action A',
      'actions:day_tap_action E',
      'actions:event_tap_action E',
      'actions:event_hold_action A',
      'actions:open_links A SLCM',
      'actions:allow_event_edit E',
      'actions:allow_event_delete E',
      'actions:hover_highlight A',
      'actions:press_animation A',
      'actions:minute_step A',
    ],
  ],
  [
    'Taps & Refresh',
    'Return to Start',
    '',
    ['actions:idle_return.minutes A', 'actions:idle_return.to A', 'actions:idle_return.devices E'],
  ],
  [
    'Taps & Refresh',
    'Refresh',
    '',
    ['actions:refresh_interval A', 'actions:refresh_on_navigate A'],
  ],
  ['Start & Layout Switcher', 'Wide Cards', '', ['card:starting_layout E']],
  [
    'Start & Layout Switcher',
    'Narrow Cards',
    '',
    ['card:narrow.view E', 'card:narrow.mode E', 'card:narrow.below E'],
  ],
  ['Start & Layout Switcher', 'Layout Switcher', '', ['card:toolbar.view_switcher_layouts E']],
  ['Year', 'What a Year Shows', '', ['card:year.sources E']],
  [
    'Year',
    'How It Opens',
    '',
    [
      'card:year.start E',
      'card:year.modes A',
      'card:year.scrolling A',
      'card:year.months A',
      'card:year.start_month E',
    ],
  ],
  ['Year', 'Trips', '', ['card:year.max_rows A']],
  ['Year', 'Countdown', '', ['card:year.countdown A', 'card:year.countdown_allday A']],
  [
    'Full-Size Settings',
    'Opens With',
    '',
    [
      'actions:overlay.view E',
      'actions:overlay.mode E',
      'actions:overlay.modes A',
      'actions:overlay.days_to_show E',
      'actions:overlay.day_tap_action E',
      'actions:overlay.size A',
    ],
  ],
  [
    'Full-Size Settings',
    'Toolbar',
    '',
    [
      'actions:overlay.toolbar.show E',
      'actions:overlay.toolbar.todos T',
      'actions:overlay.toolbar.add_event T',
      'actions:overlay.toolbar.view_switcher T',
      'actions:overlay.toolbar.mode_button T',
      'actions:overlay.toolbar.legend T',
      'actions:overlay.toolbar.reset T',
      'actions:overlay.toolbar.refresh T',
      'actions:overlay.toolbar.search T',
      'actions:overlay.toolbar.navigation T',
      'actions:overlay.toolbar.view_switcher_layouts Q',
      'actions:overlay.toolbar.size A',
    ],
  ],
  [
    'Calendar Entry',
    'Name & Look',
    '',
    [
      'calendar:name E',
      'calendar:accent_color_mode E',
      'calendar:accent_color W',
      'calendar:show_avatar E',
      'calendar:label_type E',
      'calendar:label_icon_source W',
      'calendar:label_image_source W',
      'calendar:label W',
      'calendar:label_icon_color A',
      'calendar:label_image_size A',
      'calendar:color A',
      'calendar:text_scale A',
      'calendar:day_tint A SM',
      'calendar:private A',
    ],
  ],
  [
    'Calendar Entry',
    'Which Events',
    '',
    [
      'calendar:days_of_week A',
      'calendar:event_type A',
      'calendar:starts_after A',
      'calendar:starts_before A',
      'calendar:allday_expires_at A',
      'calendar:filter_field W',
      'calendar:filter_match W',
      'calendar:blocklist A',
      'calendar:allowlist A',
      'calendar:compact_events_to_show A L',
    ],
  ],
  [
    'Calendar Entry',
    'Text Replacement',
    'replace',
    ['calendar:replace_field F', 'calendar:replace_pattern F', 'calendar:replace_with F'],
  ],
  [
    'Calendar Entry',
    'Ages & Anniversaries',
    '',
    ['calendar:year_pattern_mode E', 'calendar:year_pattern W', 'calendar:year_field A'],
  ],
  [
    'Calendar Entry',
    'Multi-Day Events',
    '',
    ['calendar:split_multiday_events A SLC', 'calendar:multiday_banners A SGM'],
  ],
  [
    'Calendar Entry',
    'Visible Event Parts',
    '',
    [
      'calendar:show_time A',
      'calendar:show_location A',
      'calendar:location_icon A',
      'calendar:show_description A SLCG',
      'calendar:show_countdown A SLCG',
      'calendar:countdown_max_days A SLCG',
      'calendar:show_countdown_allday A SLC',
      'calendar:countdown_exact_days A SLCG',
      'calendar:show_time_left A SLCG',
      'calendar:show_weather A LCGM',
    ],
  ],
  // A list's page (spec §18.2): who the list is first, in a calendar's page's order, its label as a
  // calendar's page offers one (backlog item 481), then where it appears: on calendar days. Its
  // lane and who sees it are its profile's (DESIGN A28). What This List Can Do draws facts and no
  // field, so it holds no row here.
  [
    'To-do List',
    'Name & Look',
    '',
    [
      'todo_list:name E',
      'todo_list:color E',
      'todo_list:show_avatar E',
      'todo_list:label_type E',
      'todo_list:label_icon_source W',
      'todo_list:label_image_source W',
      'todo_list:label W',
      'todo_list:label_icon_color A',
      'todo_list:text_scale A',
    ],
  ],
  [
    'To-do List',
    'Where It Appears',
    '',
    ['todo_list:hide_when_empty A', 'todo_list:show_in_calendar E'],
  ],
];

/** Every heading in the registry, entry groups and a to-do list's included. */
const HEADINGS: ReadonlyArray<HeadingDef> = [
  ...PAGES.flatMap((page) => page.headings),
  ...ENTRY_GROUPS,
  ...TODO_LIST_GROUPS,
];

describe('the page registry places every built field exactly once', () => {
  it('walks the whole corpus', () => {
    // The denominators, beside the verdicts below. A short walk shows here first: the approved
    // map places 271 ids, Month's own nine, Layouts in Switcher, the three of the month's name
    // on List's month separator, a calendar's two start hours, When Too Narrow, the events area's
    // own height pair, Full-Size Settings' three settings and its toolbar chip, List's forecast
    // on a line of its own and its two compact heights, a calendar's Image Size, the full-size
    // card's nine toolbar settings, Calendar Lanes, Minimum Lane Width, List's When Lanes Don't
    // Fit, the line between two lanes, a calendar's Lane and its Hidden by Default, Show Time Left and a calendar's five
    // countdown settings among them, and every one of them is built under some workspace and state.
    // Then the twenty-seven only a card with to-do lists builds: the Sidebar Button, the full-size
    // card's (backlog item 608), the Day Line and the To-dos page's, Show Notes (backlog item 720)
    // and Text & Spacing's eight among
    // them (backlog item 605), and a list's page's eleven: its name, its Linked Calendar, its color, its
    // label's five (as a calendar's, less Image Size), Show on Calendar Days, its Lane and its
    // conditions (backlog item 671). Then Minute Steps, on Taps & Refresh (issue #1123). Then
    // Columns' and Grid's Below That left, which When Too Narrow writes alone (backlog item 663).
    console.info(
      `Page registry: ${BUILT.size} ids built over ${STATES.length} corpus states in ` +
        `${WORKSPACES.length} workspaces; ${PLACED.length} placements.`,
    );
    expect(WORKSPACES).toHaveLength(5);
    // Then a calendar's Year Pattern, the choice that opens its two year fields (backlog item 744).
    // Then Hover Highlight and Press Animation, on Taps & Refresh (issue #1347).
    // Then the Second Calendar (backlog item 406).
    // Then a list's Hide When Empty (#1365).
    // Then a calendar's Match Words, how its two word lists match (backlog item 818).
    // Then Show Avatar on a calendar and on a list, and a list's Text Scale (backlog item 821).
    // Less a calendar's chip, Hidden by Default, Lane and conditions, and a list's Lane, Linked
    // Calendar, Lane Name and conditions, which are its profile's (DESIGN A28).
    // Then Full Size's Size (backlog item 891), and the List Switcher (904),
    // then Mode Button, on both toolbars.
    // Then the modes of Month viewers can pick (backlog item 775).
    // Then List's columns with the height it takes in one (item 768).
    // Then Now & Next and its font size (backlog item 785), the names of Grid's lanes (773) and Day
    // Cards' rows (770).
    // Then a calendar's Shade Its Days, in Month and Year (backlog item 781).
    // Then a narrow card's start: its layout, mode and width (item 788).
    // Then Return to Start's three (backlog item 786).
    // Then which mode Agenda opens in, which viewers can pick, and Summary's Lines per Day (764).
    // Then Year's eight (777), and full size's mode and those viewers can pick (764), and Grid's
    // two with Viewers Can Turn Lanes On & Off (764).
    // Then Starting Layout, which stood on the overview until it had a page (764).
    // Then whether Year's Planner scrolls (978).
    // Then what a tap on a day does at full size (764).
    // Then whether List's columns scroll on (backlog item 989), and without the height in one column.
    // Then whether a Summary does (backlog item 1014).
    // Then when Grid goes on to the next day, and its time (backlog item 1029).
    // Then whether List's columns, a Summary and Month scroll on is one (backlog item 1022).
    // Then Week Dates and Agenda's Weekend Shading (backlog item 1036).
    // Then whether Grid's hours scroll on (backlog item 1051).
    expect(BUILT.size).toBe(350);
    expect(PLACED).toHaveLength(350);
  });

  it('has no field built but unplaced', () => {
    expect([...BUILT.keys()].filter((id) => placementOf(id) === undefined)).toEqual([]);
  });

  it('places no id twice', () => {
    const counts = new Map<FieldId, number>();
    for (const { id } of PLACED) counts.set(id, (counts.get(id) ?? 0) + 1);
    expect([...counts].filter(([, count]) => count > 1).map(([id]) => id)).toEqual([]);
  });

  it('has no registry id never built', () => {
    expect(PLACED.map(({ id }) => id).filter((id) => !BUILT.has(id))).toEqual([]);
  });

  it('reports each placement where it is', () => {
    for (const { id, page, heading } of PLACED) {
      const at = placementOf(id);
      expect(at?.page, id).toBe(page);
      const headings =
        page === 'entry'
          ? ENTRY_GROUPS
          : page === 'todo_list'
            ? TODO_LIST_GROUPS
            : PAGES.find((p) => p.id === page)!.headings;
      expect(headings[at!.heading], id).toBe(heading);
    }
  });

  it('places every id where the approved map does, with its marker and scope', () => {
    const tags: ReadonlyArray<readonly [EditorWorkspace, string]> = [
      ['shared', 'S'],
      ['list', 'L'],
      ['column', 'C'],
      ['grid', 'G'],
      ['month', 'M'],
    ];
    const offered = (id: FieldId): string => {
      const scopes = tags
        .filter(([workspace]) => BUILT.get(id)?.workspaces.has(workspace))
        .map(([, tag]) => tag)
        .join('');
      return scopes === 'SLCGM' ? '' : ` ${scopes}`;
    };
    const marker = (appearance: Appearance): string => {
      if (appearance === 'essential') return 'E';
      if (appearance === 'add') return 'A';
      // Drawn only while stored, never offered: the events area's own height pair.
      if (appearance === 'kept') return 'K';
      if (appearance === 'button-rows') return 'B';
      // Start Date's chips.
      if (appearance === 'segmented') return 'R';
      // Never reached: copies and references are pinned by BORROWED_MAP.
      if (isBorrowed(appearance)) return appearance;
      if ('with' in appearance) return 'W';
      if ('family' in appearance) return 'F';
      // A toolbar control's qualifier line, under the chips.
      if ('qualifies' in appearance) return 'Q';
      // A chip: an event part (P) or a toolbar control (T).
      return appearance.chips === 'parts' ? 'P' : 'T';
    };
    const words = (key: string | undefined): string =>
      key === undefined ? '' : (EDITOR_STRINGS[key] ?? key);
    const row = (page: string, heading: string, all: HeadingDef['fields']) => {
      const fields = all.filter(([, appearance]) => !isBorrowed(appearance));
      return [
        page,
        heading,
        [...new Set(fields.flatMap(([, appearance]) => familyOf(appearance) ?? []))].join(','),
        fields.map(([id, appearance]) => `${id} ${marker(appearance)}${offered(id)}`),
      ];
    };

    const registry = [
      ...PAGES.flatMap((page) =>
        page.headings.map((heading) =>
          row(words(page.titleKey), words(heading.key), heading.fields),
        ),
      ),
      ...ENTRY_GROUPS.map((heading) => row('Calendar Entry', words(heading.key), heading.fields)),
      ...TODO_LIST_GROUPS.map((heading) => row('To-do List', words(heading.key), heading.fields)),
    ];
    const markers = new Map<string, number>();
    for (const { appearance } of PLACED) {
      markers.set(marker(appearance), (markers.get(marker(appearance)) ?? 0) + 1);
    }
    console.info(
      `Page registry against the approved map: ${APPROVED_MAP.length} headings, ` +
        `${APPROVED_MAP.flatMap(([, , , fields]) => fields).length} fields; markers ` +
        `${JSON.stringify(Object.fromEntries(markers))}.`,
    );
    // A heading made only of copies and references would be an empty row of the map.
    expect(registry.filter(([, , , fields]) => fields.length > 0)).toEqual(APPROVED_MAP);
  });
});

/**
 * Where a whole-card setting is drawn though its home is a Whole Card page: on a topic, by a row
 * that opens it at home (`reference`), or as a control of its own (`copy`), set together with the
 * layout's setting beside it. Typed out, as the approved map is.
 */
const BORROWED_MAP: ReadonlyArray<string> = [
  'How It Opens › Date Range: content:start_date_mode copy',
  'How It Opens › Date Range: content:start_date_fixed copy',
  'How It Opens › Date Range: content:start_date_offset copy',
  'Which Events › Selection & Order: content:event_type reference',
  'Which Events › Empty Days: content:hide_when_empty reference',
  // On a card with to-do lists alone, which reaches no layout's page: Card Height, as Layout
  // Defaults sets it, beside the card's background (spec §18.1).
  'Card & Header › General: layout:height_mode copy',
  'Card & Header › General: layout:fixed_height copy',
  'Card & Header › General: layout:maximum_height copy',
  'Card & Header › To-do Text: events:event_font_size copy',
  'Card & Header › To-do Text: events:time_font_size copy',
  'Card & Header › To-do Text: events:time_two_digit_hours copy',
  // Which layouts the switcher offers stands beside what the card opens in (item 764).
  'Card & Header › Toolbar: card:toolbar.view_switcher_layouts reference',
  'Days › Date: content:secondary_calendar_mode reference',
  'Days › Weeks: content:first_day_of_week reference',
  'Event Appearance › Visible Event Parts: content:time_format reference',
  'Weather › Forecast: weather:weather_entity copy',
  // On a card with to-do lists alone: the to-do lock beside the events' own, and the toolbar's
  // Sidebar Button beside how the sidebar starts (spec §18.3, §18.4).
  'To-do › Sidebar: card:toolbar.todos reference',
  'Taps & Refresh › Taps: card:todos.allow_edit reference',
  'Taps & Refresh › Taps: card:todos.allow_delete reference',
  'Full-Size Settings › Toolbar: card:todos.view_in reference',
];

describe('a whole-card setting drawn on a topic', () => {
  const words = (key: string | undefined): string =>
    key === undefined ? '' : (EDITOR_STRINGS[key] ?? key);

  it('is drawn where the approved list says, and only there', () => {
    const at = BORROWED.map(({ id, appearance, page, heading }) => {
      const title = words(PAGES.find((each) => each.id === page)?.titleKey);
      return `${title} › ${words(heading?.key)}: ${id} ${String(appearance)}`;
    });
    expect(at).toEqual(BORROWED_MAP);
  });

  it('is at home on a Whole Card page and drawn on a topic', () => {
    for (const { id, page } of BORROWED) {
      // The other way round, for a card of lists alone: Card Height at home on Size & Spacing and
      // the to-dos' text and hours on Event Appearance, drawn on Card & Header, which such a card
      // reaches.
      if (TODO_ONLY_COPIES.has(id)) {
        expect(
          [['size_spacing', 'events'].includes(placementOf(id)?.page as string), page],
          id,
        ).toEqual([true, 'card_header']);
        continue;
      }
      // The switcher's layouts are named beside the chip that draws it.
      if (id === 'card:toolbar.view_switcher_layouts') {
        expect([placementOf(id)?.page, page]).toEqual(['start', 'card_header']);
        continue;
      }
      // A to-do setting names its counterpart across the pages no layout owns, To-dos among them:
      // each is the whole card's, wherever it is drawn.
      if (isTodoField(id)) {
        expect(isUnscopedPage(placementOf(id)?.page as never), id).toBe(true);
        expect(isUnscopedPage(page as never), id).toBe(true);
        expect(
          TODO_PAGES.has(placementOf(id)?.page as never) || TODO_PAGES.has(page as never),
          id,
        ).toBe(true);
        continue;
      }
      expect(WHOLE_CARD_PAGES.has(placementOf(id)?.page as never), id).toBe(true);
      expect(WHOLE_CARD_PAGES.has(page as never), id).toBe(false);
    }
  });

  it('has one value for every layout', () => {
    // A setting a layout can store a value of its own for belongs on that layout's topic. Card
    // Height's copies edit Layout Defaults' value, the root one a card of lists alone reads.
    expect(BORROWED.map(({ id }) => id).filter((id) => !keepsNoLayoutCopy(id))).toEqual([
      ...TODO_ONLY_COPIES,
    ]);
  });

  it('is drawn once on a page, as a copy or a reference', () => {
    for (const page of PAGES) {
      const ids = page.headings.flatMap((heading) => heading.fields.map(([id]) => id));
      expect(ids.length, page.id).toBe(new Set(ids).size);
    }
  });
});

describe('the page registry is consistent with itself', () => {
  it('heads every group of settings, on every page and every calendar’s page', () => {
    // Each group is drawn as a card, and a card without a title reads as part of its neighbor.
    const untitled = [
      ...PAGES.flatMap((page) =>
        page.headings.map((heading, at) => ({ where: page.id, heading, at })),
      ),
      ...ENTRY_GROUPS.map((heading, at) => ({ where: 'entry', heading, at })),
      ...TODO_LIST_GROUPS.map((heading, at) => ({ where: 'todo_list', heading, at })),
    ]
      .filter(({ heading }) => heading.key === undefined || !(heading.key in EDITOR_STRINGS))
      .map(({ where, at }) => `${where} #${at}`);
    expect(untitled).toEqual([]);
  });

  it('orders the pages as the approved map does', () => {
    expect(PAGES.map((page) => page.id)).toEqual([
      'opening',
      'which_events',
      'card_header',
      'events_weather_language',
      'day_header',
      'events',
      'size_spacing',
      'weather',
      'todos',
      'taps_refresh',
      'start',
      'year',
      'full_size',
    ]);
  });

  it('names a mode control on the same page for every mode value', () => {
    const modes = PLACED.filter(({ appearance }) => modeControls(appearance).length > 0);
    expect(modes).toHaveLength(26);
    for (const { id, appearance, page } of modes) {
      for (const control of modeControls(appearance)) {
        expect(PLACED.find((placed) => placed.id === control)?.page, `${id} with ${control}`).toBe(
          page,
        );
      }
    }
  });

  it('keeps a gated mode value waiting on its own mode control', () => {
    const gates: ReadonlyArray<Gate> = [...Object.values(GATES), ...Object.values(ENTRY_GATES)];
    const prerequisites = (gate: Gate): ReadonlyArray<FieldId> =>
      [...gate.requires, ...(gate.anyOf ?? []).flat()].map((prereq) => prereq.field);

    for (const { id, appearance } of PLACED) {
      const gate = gates.find((candidate) => candidate.fields.includes(id));
      const controls = modeControls(appearance);
      if (gate?.kind === 'mode-value') {
        expect(controls.length, `${id} is gated as a mode value`).toBeGreaterThan(0);
      }
      if (gate !== undefined && controls.length > 0) {
        expect(gate.kind, id).toBe('mode-value');
        for (const control of controls) expect(prerequisites(gate), id).toContain(control);
      }
    }
  });

  it('puts every family member under its family heading, and only there', () => {
    const members = new Map<FamilyId, number>();
    for (const { id, appearance, heading } of PLACED) {
      const family = familyOf(appearance);
      if (family === undefined) continue;
      members.set(family, (members.get(family) ?? 0) + 1);
      expect(heading?.key, id).toBe(FAMILIES[family].titleKey);
    }
    // Every family has members, and a family heading opens on them, all together. Only Weekend
    // Colors holds two settings after them: Grid's and Month's weekend shading, a day's background
    // rather than its date's color, which the family's Reset leaves alone.
    expect([...members.keys()].sort()).toEqual(Object.keys(FAMILIES).sort());
    const after: string[] = [];
    for (const heading of HEADINGS) {
      const family = (Object.keys(FAMILIES) as FamilyId[]).find(
        (candidate) => FAMILIES[candidate].titleKey === heading.key,
      );
      if (family === undefined) continue;
      const families = heading.fields.map(([, appearance]) => familyOf(appearance));
      const run = families.findIndex((each) => each !== family);
      const count = run < 0 ? families.length : run;
      expect(families.slice(0, count), heading.key).toEqual(families.slice(0, count).fill(family));
      expect(count, heading.key).toBeGreaterThan(0);
      expect(
        families.slice(count).every((each) => each === undefined),
        heading.key,
      ).toBe(true);
      after.push(...heading.fields.slice(count).map(([id]) => id));
    }
    expect(after).toEqual([
      'layout:weekend_background_color',
      'layout:time_grid.weekend_background_color',
      'layout:month.weekend_background_color',
    ]);
    expect([...members.values()].reduce((sum, count) => sum + count, 0)).toBe(12);
  });

  it('resolves every string it names', () => {
    const keys: string[] = [];
    for (const page of PAGES) {
      keys.push(page.titleKey, ...(page.noteKey ? [page.noteKey] : []));
    }
    for (const heading of HEADINGS) {
      if (heading.key) keys.push(heading.key);
      if (heading.helperKey) keys.push(heading.helperKey);
      keys.push(...Object.values(heading.helperKeyByView ?? {}));
      keys.push(...Object.values(heading.keyByView ?? {}));
    }
    for (const family of Object.values(FAMILIES)) {
      keys.push(family.titleKey, ...(family.helperKey ? [family.helperKey] : []));
    }
    console.info(`Page registry strings: ${new Set(keys).size} keys.`);
    expect(keys.filter((key) => !(key in EDITOR_STRINGS))).toEqual([]);
  });

  it('cross-links to headings that exist', () => {
    const links = HEADINGS.flatMap((heading) => (heading.crossLink ? [heading.crossLink] : []));
    expect(links).toHaveLength(3);
    for (const link of links) {
      const target = PAGES.find((page) => page.id === link.page);
      expect(
        target?.headings.map((heading) => heading.key),
        link.heading,
      ).toContain(link.heading);
    }
  });

  it('draws each extra where it belongs, the own buttons over their own rows', () => {
    const extras = HEADINGS.flatMap((heading) => heading.extras ?? []);
    expect(extras.sort()).toEqual([
      'full-size-lines',
      'full-size-link',
      'lane-spaces',
      // Under Modes on How It Opens, and on Year's one page.
      'other-starts',
      'other-starts',
      'own-buttons',
      // Under Card Height, on Size & Spacing.
      'own-rows',
      'rules',
      // Under Days To Show and After These Days, on How It Opens.
      'scrolls-on',
      'split',
      'start-modes',
      'start-widths',
      'todo-facts',
      'todos-full-size-link',
    ]);

    const own = HEADINGS.find((heading) => heading.extras?.includes('own-buttons'));
    expect(own?.fields.map(([id]) => id)).toEqual(
      PLACED.filter(({ appearance }) => appearance === 'button-rows').map(({ id }) => id),
    );
    // What `overlay:` holds beyond Full-Size Settings' own settings, a heading with no field of its
    // own, so the approved map, which pins fields, cannot see it; and the line leading there
    // from Taps.
    const lines = HEADINGS.find((heading) => heading.extras?.includes('full-size-lines'));
    expect([lines?.key, lines?.fields]).toEqual(['heading.full_size_more', []]);
    expect(HEADINGS.find((heading) => heading.extras?.includes('full-size-link'))?.key).toBe(
      'heading.taps',
    );
    expect(HEADINGS.find((heading) => heading.extras?.includes('own-rows'))?.fields[0][0]).toBe(
      'layout:height_mode',
    );
    // A calendar entry's rules, after its own look, which a rule changes for some of its events.
    expect(ENTRY_GROUPS.find((heading) => heading.extras?.includes('rules'))?.key).toBe(
      'heading.name_and_look',
    );
    // And from To-dos View, while Offered On keeps the To-dos view for full size (item 608).
    expect(HEADINGS.find((heading) => heading.extras?.includes('todos-full-size-link'))?.key).toBe(
      'heading.todos_view',
    );
  });

  it('gives no layout a page of its own', () => {
    // Every page draws fields more than one layout builds: a layout's own settings sit on the
    // page of their topic, shown while the scope is that layout.
    for (const page of PAGES) {
      const scopes = new Set(
        page.headings.flatMap((heading) =>
          heading.fields.flatMap(([id]) => [...(BUILT.get(id)?.workspaces ?? [])]),
        ),
      );
      expect(scopes.size, page.id).toBeGreaterThan(1);
    }
  });

  it('derives which pages apply to the whole card', () => {
    // Weather is each layout's own, with the entity they share copied onto it. Full-Size
    // Settings' settings have one value for the whole card, written under `overlay:`.
    // To-dos holds the card's to-do settings, one value for the whole card.
    expect(PAGES.filter((page) => isWholeCard(page)).map((page) => page.id)).toEqual([
      'card_header',
      'events_weather_language',
      'todos',
      'start',
      'year',
      'full_size',
    ]);
    expect(isWholeCard({ headings: ENTRY_GROUPS })).toBe(false);
  });
});

/**
 * What the builders' headings, rows and groups used to say, now said by the registry. Each case
 * restates one assertion `tests/editor-schema.test.ts`, `tests/editor-layout-structure.test.ts`
 * or `tests/editor-filter.test.ts` made about a builder, against the page that draws its fields.
 * The approved map above pins every placement already; these name the claims, so a change to
 * one fails with the reason it was made.
 */
describe('the registry heads what the builders used to', () => {
  /** A heading's field ids, by page and heading key. */
  const under = (page: string, key: string): FieldId[] => {
    const heading = PAGES.find((candidate) => candidate.id === page)?.headings.find(
      (candidate) => candidate.key === key,
    );
    if (heading === undefined) throw new Error(`no heading ${key} on ${page}`);
    return heading.fields.map(([id]) => id);
  };

  it('names the two weather positions after where the forecast appears', () => {
    const date = under('weather', 'weather.date');
    const event = under('weather', 'weather.event');
    expect(date.length).toBeGreaterThan(1);
    expect(event.length).toBeGreaterThan(1);
    expect(date.every((id) => id.startsWith('weather:weather.date.'))).toBe(true);
    expect(event.every((id) => id.startsWith('weather:weather.event.'))).toBe(true);
    expect(EDITOR_STRINGS['weather.date']).toBeTypeOf('string');
    expect(EDITOR_STRINGS['weather.event']).toBeTypeOf('string');
  });

  it('captions the day-header gap and its rule together, under one heading', () => {
    const rule = ['day_header_gap', 'day_header_separator_width', 'day_header_separator_color'];
    expect(under('day_header', 'heading_gap_and_rule')).toEqual(
      ['column', 'time_grid'].flatMap((block) => rule.map((key) => `day_header:${block}.${key}`)),
    );
  });

  it('splits the rules the grid draws by direction', () => {
    expect(under('size_spacing', 'heading_between_days')).toEqual([
      'layout:day_spacing',
      'separators:day_spacing',
      'separators:day_separator_width',
      'separators:day_separator_color',
      'separators:week_separator_label',
      'separators:week_separator_width',
      'separators:week_separator_color',
      'separators:month_separator_label',
      'separators:month_separator_width',
      'separators:month_separator_color',
      'separators:month_separator_label_color',
      'separators:month_separator_label_font_size',
    ]);
    expect(under('size_spacing', 'heading_across_the_grid')).toEqual([
      'layout:time_grid.slot_minutes',
      'separators:time_grid.hour_line_width',
      'separators:time_grid.hour_line_color',
      'separators:time_grid.allday_band_line_width',
      'separators:time_grid.allday_band_line_color',
    ]);
  });

  it("heads the Events page's opening runs, state before accent and the title kept together", () => {
    const keys = PAGES.find((page) => page.id === 'events')!.headings.map((heading) => heading.key);
    const at = (key: string) => keys.indexOf(key);
    expect(at('heading_details')).toBe(0);
    expect(at('heading_event_state')).toBeGreaterThan(at('heading_details'));
    expect(at('heading_accent')).toBeGreaterThan(at('heading_event_state'));
    expect(at('heading_title')).toBeGreaterThan(at('heading_accent'));
    expect(at('heading_icon_and_badge')).toBeGreaterThan(at('heading_title'));
    expect(under('events', 'heading_title')).toEqual([
      'events:event_font_size',
      'layout:month.cell_event_font_size',
      'events:event_color',
      'events:title_max_lines',
      'events:scroll_long_titles',
    ]);
  });

  it('keeps the background tint with the accent it is mixed from', () => {
    expect(under('events', 'heading_accent')).toContain('events:event_background_opacity');
    expect(under('events', 'heading_title')).not.toContain('events:event_background_opacity');
  });

  it("captions only the toolbar's own settings with the toolbar heading, as D09 orders them", () => {
    expect(under('card_header', 'heading_toolbar')).toEqual([
      'card:toolbar.show',
      'card:toolbar.todos',
      'card:toolbar.add_event',
      'card:toolbar.view_switcher',
      'card:toolbar.mode_button',
      'card:toolbar.legend',
      'card:toolbar.reset',
      'card:toolbar.refresh',
      'card:toolbar.search',
      'card:toolbar.overlay',
      'card:toolbar.navigation',
      'card:toolbar.view_switcher_layouts',
      'card:toolbar.size',
    ]);
  });

  // The Grid page folded into the topic pages: each of its settings beside the ones of its kind,
  // where Month's own settings sit in Month too, so neither layout needs a page.
  it('places Grid’s own settings on the pages of their topics, beside Month’s', () => {
    expect(under('opening', 'heading_hours')).toEqual([
      'layout:time_grid.start_time',
      'layout:time_grid.end_time',
      'layout:time_grid.scroll',
      'layout:next_day_mode',
      'layout:next_day_time',
    ]);
    const opening = PAGES.find((page) => page.id === 'opening')!.headings.map((h) => h.key);
    expect(opening.indexOf('heading_hours')).toBe(opening.indexOf('heading.date_range') + 1);
    expect(under('which_events', 'heading_allday_multiday')).toContain(
      'layout:time_grid.allday_band_max_rows',
    );
    const size = under('size_spacing', 'heading_card_size');
    // After Card Height and the events area's own pair, which a fixed grid's hours fit into.
    expect(size.indexOf('layout:time_grid.hour_height')).toBe(
      size.indexOf('layout:max_height') + 1,
    );
    expect(under('size_spacing', 'heading_hour_labels')).toEqual([
      'layout:time_grid.axis_width',
      'layout:time_grid.show_axis_labels',
      'layout:time_grid.axis_label_minutes',
    ]);
    const spacing = PAGES.find((page) => page.id === 'size_spacing')!.headings.map((h) => h.key);
    // Only headings Grid draws nothing under come between, so Hour Labels follows its height there:
    // List's columns and compact heights, Month's narrow ones and the event rows Grid does not space.
    expect(
      spacing.slice(
        spacing.indexOf('heading_card_size') + 1,
        spacing.indexOf('heading_hour_labels'),
      ),
    ).toEqual(['heading_compact_card', 'heading_narrow_month', 'heading_event_rows']);
    expect(under('day_header', 'weekend_colors')).toContain(
      'layout:time_grid.weekend_background_color',
    );
    expect(under('day_header', 'heading_today')).toContain(
      'layout:time_grid.today_background_color',
    );
    expect(under('events', 'heading_event_state')).toEqual([
      'layout:time_grid.show_now_line',
      'events:now_color',
    ]);
    expect(under('events', 'heading_overlapping_events')).toEqual([
      'layout:time_grid.overlap_layout',
      'layout:time_grid.max_simultaneous_events',
    ]);
    expect(EDITOR_STRINGS['panel.day_header']).toBe('Days');
    expect(EDITOR_STRINGS.heading_allday_multiday).toBe('All-Day & Multi-Day');
  });

  it('draws past-event opacity beside the switch it fades for', () => {
    expect(under('which_events', 'heading.past_events')).toEqual([
      'content:show_past_events',
      'events:past_event_opacity',
    ]);
  });
});

describe('no built field is a box-mode select', () => {
  it('leaves Home Assistant a dropdown it names', () => {
    // A box-mode select is the one selector without an accessible name; Card Displays is
    // one today, and it is drawn by the chassis rather than by any of these builders.
    const nodes = [...BUILT.values()].flatMap((built) => built.nodes);
    console.info(`Page registry: ${nodes.length} built nodes checked for box-mode selects.`);
    expect(nodes.length).toBeGreaterThan(BUILT.size);
    expect(
      nodes
        .filter((node) => 'selector' in node && 'select' in node.selector)
        .filter(
          (node) =>
            'selector' in node &&
            (node.selector as { select: { mode?: string } | null }).select?.mode === 'box',
        )
        .map((node) => node.name),
    ).toEqual([]);
  });
});
