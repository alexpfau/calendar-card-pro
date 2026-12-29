/**
 * Pick From Preview's part map: which page, and which heading on it, each part of the card in
 * the preview opens.
 *
 * The selectors are the card's own class names, grouped by the place they open, so they are a contract between the card's markup
 * and this table. `tests/editor-pick-map.test.ts` holds it in both directions: it renders the card
 * in List, Columns, Grid and Month, wide and narrow, and fails on a selector that matches nothing,
 * and on a drawn element that reaches no part but a catch-all. Month's day panel is a dialog of
 * its own, outside the card, so nothing in it is picked.
 *
 * A pick reads the part under the pointer innermost first: the first element on the event's path
 * that matches an entry here decides, and where one element matches several, the earlier entry
 * wins. So a specific part comes before the general one it sits in.
 *
 * DOM-free: `views/pick.ts` does the matching.
 */

import type { FieldId } from './field-index';
import type { PageId } from './pages';
import { SIDEBAR_BUTTON } from './todos';

/** Where a part opens. */
export type PickTarget =
  | {
      readonly page: PageId;
      /** A heading on the page, by its `data-heading` key. */
      readonly heading: string;
      /** The layout whose scope the heading lives in, which a pick switches to. */
      readonly scope?: 'column' | 'grid' | 'month';
      /**
       * The setting under the heading the part is, where one is, marked and opened in place of
       * the first one drawn there; the first again where it is not drawn.
       */
      readonly field?: FieldId;
      /** The line of `overlay:` it is, under Also Set for Full Size, by its path in the YAML. */
      readonly line?: string;
    }
  /**
   * The page of what a legend chip stands for: the profile its `data-calendar` names
   * (`profile:<id>`), whose first calendar's entry opens, else its first list's page.
   */
  | { readonly calendar: true }
  /**
   * The page of the calendar an event Year draws is from (`views/pick.ts` › `sourceOf`), else Calendars
   * in Year, where a mark stands for several.
   */
  | { readonly source: true }
  /**
   * The page of the profile a part names (backlog item 821): its chip in Calendar Filter and its
   * row in the filter's menu by `data-calendar`, its lane's header by `data-lane`, each
   * `profile:<id>` (`views/pick.ts` › `profileOf`).
   */
  | { readonly profile: true }
  /**
   * The page of the to-do list a part of the card belongs to, which `todos.js` already names on it:
   * a row by its key, a sidebar block, a board card or a list's completed or folded group
   * (`views/pick.ts` › `todoListOf`).
   */
  | { readonly todoList: true }
  /**
   * The To-dos page, or on a card with lists and no calendar, which has no page of layouts to hold
   * it, the overview's To-do Lists block (spec §18.9).
   */
  | { readonly todosView: true };

/** The headings of the card's own pages whose settings the full-size card has under its Toolbar. */
const TOOLBAR_HEADINGS: ReadonlySet<string> = new Set([
  'card_header/heading_toolbar',
  'start/heading.switching',
]);

/**
 * Where a part opens while the preview draws the card as full size opens it, on Full-Size
 * Settings: the toolbar's parts open the full-size card's own Toolbar there, at the setting of the
 * same name where the part names one. Every other part opens where it always does, since full size
 * takes it from the card; the toolbar's own buttons too, which full size takes from the card, and
 * the to-do parts its opener owns, the sidebar, the rail and the rows. The sidebar's button is the
 * full-size card's own, as its other controls are.
 *
 * A part whose one setting `overlay:` has a line of its own for opens that line, since a change of
 * the card's would leave full size as it is.
 *
 * @param target - Where the part opens on the card's own pages
 * @param ownLine - The line `overlay:` holds for a setting, by its path in the YAML
 * @returns Where it opens for the full-size card
 */
export function fullSizeTarget(
  target: PickTarget,
  ownLine: (field: FieldId) => string | undefined = () => undefined,
): PickTarget {
  if (!('page' in target)) return target;
  const line = target.field && ownLine(target.field);
  if (line !== undefined) return { page: 'full_size', heading: 'heading.full_size_more', line };
  if (!TOOLBAR_HEADINGS.has(`${target.page}/${target.heading}`)) return target;
  const field = target.field?.replace(/^card:toolbar\./, 'actions:overlay.toolbar.');
  return { page: 'full_size', heading: 'heading_toolbar', ...(field !== undefined && { field }) };
}

/**
 * The parts, each a selector list naming every class that opens one place, in the order an
 * element matching several is decided. The last two are catch-alls: a click between parts opens
 * the card's size, and anywhere else on the card Card & Header.
 */
export const PICK_PARTS: ReadonlyArray<readonly [selectors: string, target: PickTarget]> = [
  // A profile's chip and its row in the filter's menu, its face included: the profile's page,
  // before a calendar's.
  [
    '.legend-chip[data-calendar^="profile:"], .legend-menu-row[data-calendar^="profile:"]',
    { profile: true },
  ],
  ['.legend-chip', { calendar: true }],
  ['.custom-button', { page: 'card_header', heading: 'toolbar.buttons.heading' }],
  ['.card-header', { page: 'card_header', heading: 'heading.general' }],
  // The switcher opens Layouts in Switcher, in either form: its segments, or the button a narrow
  // card collapses it into and that button's menu.
  [
    '.view-switcher, .view-switcher-collapsed',
    {
      page: 'start',
      heading: 'heading.switching',
      field: 'card:toolbar.view_switcher_layouts',
    },
  ],
  // The mode button beside the date, and its menu, open the control that turns them on.
  [
    '.mode-button, .mode-menu',
    { page: 'card_header', heading: 'heading_toolbar', field: 'card:toolbar.mode_button' },
  ],
  // The filter's menu button, its menu and its row of chips open the Calendar Filter chip, under
  // which its form is chosen; a profile's chip or row opens that profile, above.
  [
    '.legend-button, .legend-menu, .legend-chips',
    { page: 'card_header', heading: 'heading_toolbar', field: 'card:toolbar.legend' },
  ],
  ['.card-toolbar', { page: 'card_header', heading: 'heading_toolbar' }],
  // Whatever is pressed in it, an event among them: the lines are one setting.
  [
    '.now-next, .now-next *',
    { page: 'card_header', heading: 'heading.now_next', field: 'card:now_next' },
  ],
  ['.today-indicator-container', { page: 'day_header', heading: 'today_indicator' }],
  [
    '.week-number, .week-number-cell, .column-week-number, .month-week-number, .month-weekday-gutter',
    { page: 'day_header', heading: 'heading.weeks' },
  ],
  ['.event-weather', { page: 'weather', heading: 'weather.event' }],
  ['.weather', { page: 'weather', heading: 'weather.date' }],
  [
    '.date-column, .column-day-header, .grid-day-header, .month-weekdays, .month-date, .month-day-list-date',
    { page: 'day_header', heading: 'heading.date' },
  ],
  [
    '.separator, .separator-cell, .week-separator, .month-separator, .column-separator, .grid-separator',
    { page: 'size_spacing', heading: 'heading_between_days' },
  ],
  // A line between two lanes opens its width, under Between Lanes.
  [
    '.lane-rule',
    {
      page: 'size_spacing',
      heading: 'heading_between_lanes',
      field: 'separators:lane_separator_width',
    },
  ],
  ['.empty-day-title', { page: 'which_events', heading: 'heading_nothing' }],
  // A lane's header, the picture and name in it included, and a lane's part of a day around its
  // events, open Calendar Lanes: before the labels, which a header holds too. So do the band behind
  // Columns' dates and the line before the first lane, which no option of the lines sets.
  // A lane of one profile's: its header, its picture and name included, opens that profile, whose
  // page holds its lane. A lane shared by name, which no one profile owns, opens Calendar Lanes.
  ['.lane-header[data-lane^="profile:"], .lane-header[data-lane^="profile:"] *', { profile: true }],
  [
    '.lane-header, .lane-header *, .lane-corner, .lane-cell, .lane-band, .lane-rail',
    { page: 'opening', heading: 'heading_lanes', field: 'layout:lanes' },
  ],
  // An icon inside an all-day title pill is drawn twice, the copy under it included.
  [
    '.allday-badge, .allday-title-pill, .calendar-label, .label-icon, .pill-label-under',
    { page: 'events', heading: 'heading_icon_and_badge' },
  ],
  // A Summary's snippet, whose parts are a Wide Month line's in the sizes every row's take, the day
  // of its trip in its time's, and the rest of a day's lines and "+N" the card's size.
  [
    '.summary-snippet .month-line-title',
    { page: 'events', heading: 'heading_title', field: 'events:event_font_size' },
  ],
  [
    '.summary-snippet .month-line-time, .summary-day-of',
    { page: 'events', heading: 'time', field: 'events:time_font_size' },
  ],
  ['.summary-more, .summary-cell', { page: 'size_spacing', heading: 'heading_card_size' }],
  // A title in the Wide Month's days, a line's or a bar's, opens the size its days draw titles at;
  // any other title, a row's in the Day List among them, the size every row's title takes. A to-do's
  // scrolling title is drawn as an event's (`todos/row.ts`) and stays part of its row, its list's.
  [
    '.month-line-title, .month-bar .grid-banner-title',
    {
      page: 'events',
      heading: 'heading_title',
      scope: 'month',
      field: 'layout:month.cell_event_font_size',
    },
  ],
  [
    '.event-title:not(.todo-title-text), .grid-banner-title',
    { page: 'events', heading: 'heading_title', field: 'events:event_font_size' },
  ],
  // Time left opens its own part, as the countdown beside it does not: Countdown & Progress holds
  // no option of time left's.
  ['.time-left', { page: 'events', heading: 'heading_details', field: 'events:show_time_left' }],
  ['.time-countdown, .progress-bar', { page: 'events', heading: 'progress' }],
  ['.now-indicator', { page: 'events', heading: 'heading_event_state' }],
  // A time in the Wide Month's days, a line's or a bar's, and a bar's length open the size its days
  // draw times at; any other time, a row's in the Day List among them, the size every row's takes.
  [
    '.month-line-time, .month-bar .grid-banner-time, .month-bar .grid-banner-duration',
    { page: 'events', heading: 'time', scope: 'month', field: 'layout:month.cell_time_font_size' },
  ],
  ['.time', { page: 'events', heading: 'time', field: 'events:time_font_size' }],
  ['.location', { page: 'events', heading: 'location' }],
  ['.description', { page: 'events', heading: 'description' }],
  ['.event-accent-bar', { page: 'events', heading: 'heading_accent' }],
  ['.grid-banner', { page: 'which_events', heading: 'heading_allday_multiday' }],
  // Grid's own parts open their settings where each topic keeps them, in Grid.
  [
    '.grid-now-line, .grid-now-dot, .grid-now-pill, .grid-now-rail',
    {
      page: 'events',
      heading: 'heading_event_state',
      scope: 'grid',
      field: 'layout:time_grid.show_now_line',
    },
  ],
  [
    '.grid-event-overflow',
    {
      page: 'events',
      heading: 'heading_overlapping_events',
      scope: 'grid',
      field: 'layout:time_grid.max_simultaneous_events',
    },
  ],
  [
    '.grid-more, .grid-allday-band',
    {
      page: 'which_events',
      heading: 'heading_allday_multiday',
      scope: 'grid',
      field: 'layout:time_grid.allday_band_max_rows',
    },
  ],
  [
    '.grid-weekend',
    {
      page: 'day_header',
      heading: 'weekend_colors',
      scope: 'grid',
      field: 'layout:time_grid.weekend_background_color',
    },
  ],
  [
    '.grid-today',
    {
      page: 'day_header',
      heading: 'heading_today',
      scope: 'grid',
      field: 'layout:time_grid.today_background_color',
    },
  ],
  // The count of what lies outside the hours in view opens whether the rest of the day is a scroll away.
  [
    '.grid-past-mark',
    {
      page: 'opening',
      heading: 'heading_hours',
      scope: 'grid',
      field: 'layout:time_grid.scroll',
    },
  ],
  // A day's body between its events is as tall as Height Per Hour makes it.
  [
    '.grid-day-body',
    {
      page: 'size_spacing',
      heading: 'heading_card_size',
      scope: 'grid',
      field: 'layout:time_grid.hour_height',
    },
  ],
  ['.event', { page: 'events', heading: 'heading_details' }],
  ['.event-gap-row', { page: 'size_spacing', heading: 'heading_event_rows' }],
  ['.grid-axis', { page: 'size_spacing', heading: 'heading_hour_labels', scope: 'grid' }],
  ['.grid-rules', { page: 'size_spacing', heading: 'heading_across_the_grid', scope: 'grid' }],
  ['.grid-container', { page: 'opening', heading: 'heading_hours', scope: 'grid' }],
  // A Narrow Month's day, and its dots, open what made it narrow, under Wide or Narrow Month; a
  // wide one's, and the rest of the weeks, open the card's size, which sets how many lines a day
  // holds before "+N more".
  [
    '.month-narrow-marks, .month-narrow .month-day',
    {
      page: 'size_spacing',
      heading: 'heading_narrow_cards',
      scope: 'month',
      field: 'layout:month.min_day_width',
    },
  ],
  // Around the days of a list that goes on: the way back to earlier ones, and that more are loading.
  [
    '.month-days-back, .month-days-status',
    {
      page: 'opening',
      heading: 'heading.date_range',
      scope: 'month',
      field: 'layout:scroll',
    },
  ],
  // The day's name under a small month whose list goes on, and the button that folds the month there.
  [
    '.month-foot, .month-fold',
    {
      page: 'opening',
      heading: 'heading.date_range',
      scope: 'month',
      field: 'layout:scroll',
    },
  ],
  // The Day List, its room and its "+N more" open Narrow Month Height, whose room the list fits
  // its rows to: its events and its day's name keep the parts above.
  [
    '.month-day-list-more, .month-day-list-rows, .month-day-list',
    {
      page: 'size_spacing',
      heading: 'heading_narrow_month',
      scope: 'month',
      field: 'layout:month.narrow_card_height',
    },
  ],
  [
    '.month-more, .month-day, .month-container',
    { page: 'size_spacing', heading: 'heading_card_size', scope: 'month' },
  ],
  ['.day-column', { page: 'size_spacing', heading: 'heading_narrow_cards', scope: 'column' }],
  // Year's own parts: what it draws of an event opens the calendar it is from, the rest Year's page.
  [
    '.year-pill, .columns-pill',
    { page: 'year', heading: 'heading.year_trips', field: 'card:year.max_rows' },
  ],
  ['.year-item-when', { page: 'year', heading: 'heading.year_countdown' }],
  [
    '.year-bar, .year-mark, .year-icons, .year-repeat, .year-item, .year-often-thing, .year-wash-name, .columns-bar, .columns-on, .columns-shade-name',
    { source: true },
  ],
  [
    '.year-name, .year-month-name, .columns-name',
    { page: 'year', heading: 'heading.year_opens', field: 'card:year.start_month' },
  ],
  ['.year-planner, .year-columns, .year-list', { page: 'year', heading: 'heading.year_opens' }],
  ['.content-container', { page: 'size_spacing', heading: 'heading_card_size' }],
  ['.header-container, ha-card', { page: 'card_header', heading: 'heading.general' }],
];

/** The catch-alls: a part found only through one of these was not mapped on its own. */
export const PICK_CATCH_ALLS: ReadonlySet<string> = new Set([
  '.content-container',
  '.header-container, ha-card',
]);

/**
 * The to-do parts (spec §18.9), decided as the card's own are, innermost first: the toolbar's
 * sidebar button and the switcher's To-dos segment; what belongs to one list, by the key `todos.js`
 * gives its rows and blocks; the sidebar's mode, its Today headings and the sidebar itself; and the
 * To-dos view, whose rail, tiles, pane and board open the To-dos page, as its way in, the minimal
 * switcher, does. Each is drawn only on a card with lists, so a card without lists meets none of
 * them. They come before the card's own parts (`PICK_ORDER`), since a list's row in Calendar
 * Filter's menu is a row of the menu as well.
 */
export const TODO_PICK_PARTS: ReadonlyArray<readonly [selectors: string, target: PickTarget]> = [
  // A list's row in a profile's split in the filter's menu, which the legend marks as a list's
  // (`.todo-list`) and names by its id (`data-calendar`): that list's page. Never by the id's
  // domain, since a `todo.*` entity can be a calendar entry too, whose row is a calendar's. A chip
  // and a profile's own row name the profile, which `PICK_PARTS` opens.
  ['.legend-menu-row.todo-list', { todoList: true }],
  // A profile's own row heading its split in the filter's menu, named by `data-person`: the
  // profile's page, as its chip's.
  ['.legend-menu-row[data-person^="profile:"]', { profile: true }],
  // The minimal switcher, the To-dos view's way in where no switcher of the toolbar's is drawn,
  // either segment: the To-dos page, as the rest of the view.
  ['.view-switcher[data-minimal], .view-switcher[data-minimal] > button', { todosView: true }],
  [
    '.todo-sort, .todo-sort-menu',
    { page: 'todos', heading: 'heading.todos_view', field: 'card:todos.default_sort' },
  ],
  ['.todos-button', { page: 'card_header', heading: 'heading_toolbar', field: SIDEBAR_BUTTON }],
  [
    '.todos-entry',
    {
      page: 'start',
      heading: 'heading.switching',
      field: 'card:toolbar.view_switcher_layouts',
    },
  ],
  // A row of one list, a list's block in the sidebar, its board card, its completed and folded
  // groups, its row under My Lists, a Grid pill or marker of one to-do: that list's page.
  [
    '.todo-row[data-key], .todo-cell[data-key], .todo-line[data-key], .todo-grid-pill[data-key], .todo-grid-marker[data-key], .todo-sb-block[data-block-key^="list:"] .todo-sb-head, .todo-board-card, .todo-group[data-group^="completed:"], .todo-group[data-group^="fold:"], .todo-rail-row[data-at^="list:"]',
    { todoList: true },
  ],
  // What the calendar's days draw for their to-dos but a list's own: the overdue entry, on a List
  // or Columns day's date or in a day's rows, a wide month's "+N more" of to-dos, its date-row
  // mark, and Grid's overdue entry after its date and a marker standing for several to-dos (spec
  // §18.9). A narrow day's to-dos are segments of its capsule.
  [
    '.todo-entry, .todo-entry-line, .month-more.todo-cal, .todo-month-mark, .todo-grid-entry, .todo-grid-mark, .todo-grid-group',
    { page: 'todos', heading: 'heading.todos_in_calendar' },
  ],
  // The row that shows one list at a time.
  [
    '.todo-sb-switcher',
    { page: 'todos', heading: 'heading.todos_sidebar', field: 'card:todos.sidebar_list_switcher' },
  ],
  // The sidebar's mode, and the headings of Today's sections: how it starts.
  [
    '.todo-sb-mode, .todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head',
    { page: 'todos', heading: 'heading.todos_sidebar', field: 'card:todos.sidebar_mode' },
  ],
  [
    '.todo-sidebar',
    { page: 'todos', heading: 'heading.todos_sidebar', field: 'card:todos.sidebar' },
  ],
  [
    '.todo-rail, .todo-tiles, .todo-pane-title, .todo-board, .todo-view, .todo-status',
    { todosView: true },
  ],
];

/**
 * Every part in the order a pick decides an element by: the to-do parts, which a card without
 * lists never draws, before the card's own, so a list's row in the filter's menu is not taken for
 * the menu; then the two catch-alls, so a to-do part is never taken for the space around it.
 */
export const PICK_ORDER: ReadonlyArray<readonly [selectors: string, target: PickTarget]> = [
  ...TODO_PICK_PARTS,
  ...PICK_PARTS.filter(([selectors]) => !PICK_CATCH_ALLS.has(selectors)),
  ...PICK_PARTS.filter(([selectors]) => PICK_CATCH_ALLS.has(selectors)),
];
