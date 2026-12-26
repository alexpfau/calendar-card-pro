/**
 * What the editor shows a card with to-do lists, decided in one place: whether the card has a
 * list (`todosApply`), whether it has a calendar beside it (`todosMixed`), and the fields only
 * such a card builds. Every reader takes them from here: the builders, the plan, search, the
 * overview and the gate corpus, so a card without lists meets none of it (spec §18.1, §21).
 *
 * DOM-free, and free of Day.js, as the editor's own modules are.
 */

import type { FieldId } from './field-index';
import * as Config from '../../config/config';
import { NO_TODOS, type TodoSetup, resolveTodoSetup } from '../../config/todo-config';
import type * as Types from '../../config/types';
import { DRAWN_VIEWS } from '../../config/views';
import * as Helpers from '../../utils/helpers';

/**
 * The configuration as its YAML writes the switcher's list, read from a merged one. The editor
 * spreads its YAML over `DEFAULT_CONFIG` (`element.ts` › `_adopt`) and the card merges it
 * (`Config.mergeConfig`); both leave the shipped default's own array in place where the YAML
 * writes no `toolbar.view_switcher_layouts`. That array, by identity, is the one sign a merged
 * configuration gives that the list is not written, which `resolveTodoSetup` must know: a card
 * that writes none offers To-dos (spec §8.1, rule 3). A copy of the default, as `structuredClone`
 * makes, reads as written.
 *
 * @param config - Merged configuration
 * @returns The configuration, the filled-in list left out
 */
export function writtenOf(config: Readonly<Types.Config>): Readonly<Record<string, unknown>> {
  const toolbar: unknown = config.toolbar;
  if (
    !Helpers.isConfigBlock(toolbar) ||
    toolbar.view_switcher_layouts !== Config.DEFAULT_CONFIG.toolbar?.view_switcher_layouts
  ) {
    return config as unknown as Record<string, unknown>;
  }
  const rest: Record<string, unknown> = { ...toolbar };
  delete rest.view_switcher_layouts;
  return { ...(config as unknown as Record<string, unknown>), toolbar: rest };
}

/**
 * The card's to-do setup as the editor reads it (`resolveTodoSetup`): from the YAML where the
 * caller holds it, else from the merged configuration as written (`writtenOf`).
 *
 * @param config - Merged configuration
 * @param raw - The YAML, where the caller holds it
 * @returns The setup; `NO_TODOS` for a card without a valid list
 */
export function todoSetupOf(
  config: Readonly<Types.Config>,
  raw?: Readonly<Record<string, unknown>>,
): TodoSetup {
  return resolveTodoSetup(raw ?? writtenOf(config), config);
}

/**
 * Whether the card has a valid to-do list: what every to-do field, page and row of the editor
 * waits on (spec §18.1). Read from the configuration alone, as the card's kind is.
 *
 * @param config - Merged configuration
 * @returns `true` for a card with a list
 */
export function todosApply(config: Readonly<Types.Config>): boolean {
  return resolveTodoSetup({}, config).kind !== 'none';
}

/**
 * Whether the card has a list and a calendar: what the sidebar, the calendar's days and the
 * switcher's To-dos option wait on.
 *
 * @param config - Merged configuration
 * @returns `true` for a mixed card
 */
export function todosMixed(config: Readonly<Types.Config>): boolean {
  return resolveTodoSetup({}, config).kind === 'mixed';
}

/**
 * Whether the card has lists and no calendar, so its body is the To-dos view alone.
 *
 * @param config - Merged configuration
 * @returns `true` for a to-do-only card
 */
export function todoOnly(config: Readonly<Types.Config>): boolean {
  return resolveTodoSetup({}, config).kind === 'todo-only';
}

/** The To-dos page (spec §18.3). */
export const TODOS_PAGE = 'todos';

/** The Sidebar Button chip on Card & Header, and its reference rows elsewhere. */
export const SIDEBAR_BUTTON: FieldId = 'card:toolbar.todos';

/** The Sidebar Button chip of the card opened full size, on Full-Size Settings. */
export const FULL_SIZE_SIDEBAR_BUTTON: FieldId = 'actions:overlay.toolbar.todos';

/**
 * Whether a chip is the Sidebar Button, the card's own or the full-size card's.
 *
 * @param id - A field
 * @returns `true` for either Sidebar Button
 */
export function isSidebarButton(id: FieldId): boolean {
  return id === SIDEBAR_BUTTON || id === FULL_SIZE_SIDEBAR_BUTTON;
}

/**
 * The fields only a card with lists builds, each with the kind of card it needs: `mixed` for
 * what acts beside a calendar, `apply` for what every card with a list has. Each Sidebar Button
 * waits on its toolbar as well, as every other toolbar control does.
 */
export const TODO_FIELDS: Readonly<Record<FieldId, 'apply' | 'mixed'>> = {
  [SIDEBAR_BUTTON]: 'apply',
  [FULL_SIZE_SIDEBAR_BUTTON]: 'apply',
  'card:todos.sidebar': 'mixed',
  'card:todos.sidebar_mode': 'mixed',
  'card:todos.sidebar_list_switcher': 'mixed',
  'card:todos.sidebar_min_rows': 'mixed',
  'card:todos.view_in': 'mixed',
  'card:todos.default_sort': 'apply',
  'card:todos.show_completed': 'mixed',
  'card:todos.show_notes': 'apply',
  'card:todos.all_min_rows': 'apply',
  'card:todos.sidebar_width': 'apply',
  // The rail draws the density, the list names and the secondary text on every card with a list;
  // a to-do's title and its row are the sidebar's, beside a calendar.
  'card:todos.sidebar_density': 'apply',
  'card:todos.sidebar_list_name_font_size': 'apply',
  'card:todos.sidebar_list_name_color': 'apply',
  'card:todos.sidebar_todo_font_size': 'mixed',
  'card:todos.sidebar_todo_color': 'mixed',
  'card:todos.sidebar_secondary_font_size': 'apply',
  'card:todos.sidebar_secondary_color': 'apply',
  'card:todos.sidebar_row_height': 'mixed',
  'card:todos.allow_edit': 'apply',
  'card:todos.allow_delete': 'apply',
  // The day line, through the days of a calendar's layouts, which a card with lists draws.
  'events:day_line_mode': 'mixed',
};

/**
 * Whether a field is one only a card with lists builds.
 *
 * @param id - Field id
 * @returns `true` for a to-do field
 */
export function isTodoField(id: FieldId): boolean {
  return Helpers.hasOwn(TODO_FIELDS, id);
}

/**
 * Whether a to-do field's kind of card is this one: every card with a list for `apply`, one with a
 * calendar too for `mixed`. A card of another kind builds the field in no layout.
 *
 * @param id - A to-do field's id
 * @param config - Merged configuration
 * @returns `true` where the card builds it
 */
export function todoFieldApplies(id: FieldId, config: Readonly<Types.Config>): boolean {
  return TODO_FIELDS[id] === 'mixed' ? todosMixed(config) : todosApply(config);
}

/**
 * The toolbar controls a to-do-only card withholds, since they act on calendars: Layout Switcher and
 * its layouts, Mode Button, and Date Navigation (spec §18.4). Search stays: it finds the card's to-dos
 * (backlog items 530 and 608). So does Calendar Filter, which hides the card's lists.
 */
export const CALENDAR_TOOLBAR_FIELDS: ReadonlyArray<FieldId> = [
  'card:toolbar.view_switcher',
  'card:toolbar.view_switcher_layouts',
  'card:toolbar.mode_button',
  'card:toolbar.navigation',
];

/** The same controls on the full-size card's toolbar, which Full Size withholds alike. */
export const FULL_SIZE_CALENDAR_FIELDS: ReadonlyArray<FieldId> = CALENDAR_TOOLBAR_FIELDS.map(
  (id) => id.replace(/^card:toolbar\./, 'actions:overlay.toolbar.') as FieldId,
);

/**
 * The settings a to-do-only card withholds beyond its toolbar's, since it loads no events and
 * draws no day (backlog item 608): what is on now and next, what the card opens in, when its events start and which kind, the forecast, a press on a
 * day or an event and the event locks, the refresh of its events, and the layout, the days and the
 * day's tap of the card opened full size, which opens on its To-dos view. Its card tap and hold, its time
 * format, week start and language stay: they act on the card and its to-dos.
 */
export const CALENDAR_FIELDS: ReadonlyArray<FieldId> = [
  'card:now_next',
  'card:starting_layout',
  // Beside it, so it waits on the calendar the page waits on before the toolbar.
  'card:toolbar.view_switcher_layouts',
  'card:narrow.view',
  'card:narrow.mode',
  'card:narrow.below',
  'content:start_date_mode',
  'content:event_type',
  'weather:weather_entity',
  'actions:day_tap_action',
  'actions:event_tap_action',
  'actions:event_hold_action',
  'actions:open_links',
  'actions:allow_event_edit',
  'actions:allow_event_delete',
  'actions:overlay.view',
  'actions:overlay.mode',
  'actions:overlay.modes',
  'actions:overlay.days_to_show',
  'actions:overlay.day_tap_action',
  'actions:refresh_interval',
  'actions:refresh_on_navigate',
];

/**
 * Whether a field waits on a calendar where the card has lists and none: a to-do field for a
 * mixed card, a toolbar control that acts on calendars, on the card or full size, or a setting
 * that acts on events alone (`CALENDAR_FIELDS`).
 *
 * @param id - Field id
 * @returns `true` for a field a to-do-only card withholds
 */
export function needsCalendar(id: FieldId): boolean {
  return (
    TODO_FIELDS[id] === 'mixed' ||
    CALENDAR_TOOLBAR_FIELDS.includes(id) ||
    FULL_SIZE_CALENDAR_FIELDS.includes(id) ||
    CALENDAR_FIELDS.includes(id)
  );
}

/**
 * The settings every card with to-do lists withholds, since the card ignores them there: Hide The
 * Card When Empty, as the lists are always something to show (spec §2.2).
 */
export const NO_LIST_FIELDS: ReadonlyArray<FieldId> = ['content:hide_when_empty'];

/**
 * Whether a field waits on a card without to-do lists.
 *
 * @param id - Field id
 * @returns `true` for a field every card with a list withholds
 */
export function needsNoList(id: FieldId): boolean {
  return NO_LIST_FIELDS.includes(id);
}

/**
 * What a switcher's list offers to choose: the layouts, and To-dos after them on a card with to-do
 * lists and a calendar. The editor draws the list as checkboxes of its own (`chips.ts`); its
 * options name each one's label.
 *
 * @param todos - Whether the card has to-do lists and a calendar
 * @returns The values
 */
export function switcherValues(todos: boolean): ReadonlyArray<string> {
  return todos ? [...DRAWN_VIEWS, 'todos'] : DRAWN_VIEWS;
}

/** The setup of a card without lists, for a caller that has none to hand. */
export { NO_TODOS };
