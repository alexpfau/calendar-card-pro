/**
 * What a card must know about its to-do lists before `todos.js` arrives: whether it has any, its
 * kind, whether the To-dos view is reachable, the layout under it, and how the sidebar starts.
 *
 * Eager, as every card runs it, so it holds nothing more and says nothing: a card without a valid
 * list gets {@link NO_TODOS}, a frozen record no other member of which is read, and nothing else
 * here runs for it. The lists in full, the lock, the sidebar's row minimum and every warning about
 * what was written live in `todos/config.ts`, which `todos.js` reads. The merged configuration is
 * never stripped of `todo_lists`, `todos` or `overlay`, because `hass-relevance.ts` ›
 * `configEntityIds` walks every entity-shaped string in it, and removing one would change what a
 * card watches.
 */

import type * as Types from './types';
import { DRAWN_VIEWS } from './views';
import { CALENDAR_ID, isTodoListId } from '../todos/id';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, fixedSidebarWidth } from '../todos/sidebar-width';
import { isConfigBlock } from '../utils/helpers';
import type { TodoListSorts } from '../utils/todo-choice';
import { type ListEntry, normalizeVisibility } from '../utils/visibility';

/** A card's kind, from its configuration alone. */
export type TodoKind = 'none' | 'mixed' | 'todo-only';

/** What every to-do reader takes a card's lists and choices from, before `todos.js` and after. */
export interface TodoSetup {
  readonly kind: TodoKind;
  /** The lists' entity ids, in the order written, each once. */
  readonly lists: ReadonlyArray<string>;
  /** Whether a list shows on calendar days (`show_in_calendar`), which `day_line: auto` reads. */
  readonly onCalendarDays: boolean;
  /** `view: todos` on a card with calendars: it starts on the To-dos view. */
  readonly startsOnTodos: boolean;
  /** The layout a calendar choice returns to. */
  readonly returnLayout: Types.EffectiveView;
  /**
   * `toolbar.view_switcher_layouts` as the YAML writes it, where it writes a list, an empty one
   * included: its order, and members the card cannot draw, kept.
   */
  readonly rawSwitcher?: ReadonlyArray<unknown>;
  /** Whether the To-dos view is reachable on this card (spec §8.1). */
  readonly reachable: boolean;
  /** How the sidebar starts where it fits (`todos.sidebar`). */
  readonly sidebar: Types.TodoSidebarPolicy;
  /** The mode it starts in (`todos.sidebar_mode`). */
  readonly sidebarMode: Types.TodoSidebarMode;
  /** The authored width, apart from any width a viewer chooses. */
  readonly sidebarWidth?: number;
}

/**
 * What a card with lists hands the full-size overlay's card (`OverlayFrame.todos`), which takes
 * its to-do state from it alone: the overlay's own `todo_lists` and `todos` are never read, so an
 * overlay can neither add lists nor widen the lock. Its `toolbar.todos` is read, as the rest of its
 * toolbar is: whether the full-size card draws the sidebar's button is a toolbar setting.
 */
export interface OverlayTodos {
  /** The opener's setup. */
  readonly setup: TodoSetup;
  /** The dashboard card that owns the overlay's check-offs. */
  readonly openerCardId: string;
  /** The opener's body. */
  readonly surface: 'calendar' | 'todos';
  /**
   * The opener's left column, its sidebar and its To-dos view's rail, open or closed, where it
   * docks a sidebar or its viewer chose; absent otherwise, where the overlay decides as a card does.
   */
  readonly sidebarOpen?: boolean;
  /** The opener's preferred width, not the width its layout clamped it to. */
  readonly sidebarWidth?: number;
  /**
   * The opener's To-dos destination, sidebar mode and list, and add mode, which `todos.js` hands
   * over once it is here (`TodoRuntime.overlayState`); its defaults before.
   */
  readonly destination?: string;
  readonly sidebarMode?: Types.TodoSidebarMode;
  readonly sidebarList?: string;
  readonly addMode?: 'event' | 'todo';
  readonly listSorts?: TodoListSorts;
  /** The opener's lists, normalized, and its `todos:` block resolved, its lock included. */
  readonly lists?: ReadonlyArray<Types.ResolvedTodoList>;
  readonly todos?: Types.ResolvedTodosConfig;
  /** The lists the opener's filter hides. */
  readonly hiddenLists: ReadonlyArray<string>;
  /**
   * What keeps the add-row drafts the two cards share, the opener's token (`TodoHost.draftOwner`):
   * carried here, so they stay shared while the opener is off the page (RV1 finding 60).
   */
  readonly draftOwner?: object;
}

/** The setup of a card without a valid to-do list. Nothing else of it is ever read. */
export const NO_TODOS: TodoSetup = Object.freeze({
  kind: 'none',
  lists: [],
  onCalendarDays: false,
  startsOnTodos: false,
  returnLayout: 'list',
  reachable: false,
  sidebar: 'auto',
  sidebarMode: 'lists',
});

/**
 * The lists `todo_lists` names, as entity ids: each `todo.*` id an entry names, in order, once.
 * The same ids `todos/config.ts` › `normalizeTodoLists` keeps, said nothing about.
 *
 * @param value - `todo_lists` as written
 * @returns The ids
 */
export function todoListIds(value: unknown): string[] {
  const ids: string[] = [];
  for (const item of typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) {
    const id: unknown = isConfigBlock(item) ? item.entity : item;
    if (isTodoListId(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Each list `todo_lists` names, as far as its visibility goes (backlog item 671): its first
 * entry's own conditions, and the calendar it follows, read as `todos/config.ts` ›
 * `normalizeTodoLists` reads them.
 *
 * @param value - `todo_lists` as written
 * @returns The lists, in order, once each
 */
export function listVisibility(value: unknown): ListEntry[] {
  const lists: ListEntry[] = [];
  for (const item of typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) {
    const id: unknown = isConfigBlock(item) ? item.entity : item;
    if (!isTodoListId(id) || lists.some((list) => list.entity === id)) continue;
    const block = isConfigBlock(item) ? item : {};
    const link = typeof block.link_calendar === 'string' ? block.link_calendar.trim() : '';
    lists.push({
      entity: id,
      visibility: normalizeVisibility(block.visibility),
      link_calendar: CALENDAR_ID.test(link) ? link : undefined,
    });
  }
  return lists;
}

/**
 * Whether a list `todo_lists` names shows on calendar days: its first entry's `show_in_calendar`
 * is anything but `false`, as `todos/config.ts` › `normalizeTodoLists` reads it.
 *
 * @param value - `todo_lists` as written
 * @returns `true` where one does
 */
export function listsOnCalendarDays(value: unknown): boolean {
  const seen = new Set<string>();
  for (const item of typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) {
    const id: unknown = isConfigBlock(item) ? item.entity : item;
    if (!isTodoListId(id) || seen.has(id)) continue;
    seen.add(id);
    if (!isConfigBlock(item) || item.show_in_calendar !== false) return true;
  }
  return false;
}

/**
 * The largest scale a to-do is drawn at on the calendar days: each list's own `text_scale` (backlog
 * item 821: an upgraded linked list carries its calendar's as its own), else, as `todos/model.ts`
 * reads it, the `text_scale` of the first entry of the calendar it links, 1 for neither.
 * A ring is drawn at its list's scale, so the largest one is what a lane reserves room for
 * (`ViewConfig.laneStartRoomPx`).
 *
 * @param value - `todo_lists` as written, or a full-size card's opener's lists, resolved
 * @param entities - The card's calendars, normalized
 * @param resolved - Whether `value` is resolved lists, which link as the opener read them
 *   (`linked`) rather than as written (`link_calendar`)
 * @returns The scale, 1 where no list is scaled
 */
export function calendarDayScale(
  value: unknown,
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
  resolved = false,
): number {
  const seen = new Set<string>();
  let largest = 0;
  for (const item of typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) {
    const id: unknown = isConfigBlock(item) ? item.entity : item;
    if (!isTodoListId(id) || seen.has(id)) continue;
    seen.add(id);
    if (isConfigBlock(item) && item.show_in_calendar === false) continue;
    const written = isConfigBlock(item) ? item[resolved ? 'linked' : 'link_calendar'] : undefined;
    const link = resolved
      ? isConfigBlock(written) && typeof written.entity === 'string'
        ? written.entity
        : ''
      : typeof written === 'string'
        ? written.trim()
        : '';
    const entry = CALENDAR_ID.test(link)
      ? (entities ?? []).find((each) => (typeof each === 'string' ? each : each?.entity) === link)
      : undefined;
    const look = isConfigBlock(item) && isConfigBlock(item.look) ? item.look : undefined;
    const scale =
      [look?.text_scale, isConfigBlock(item) ? item.text_scale : undefined].find(
        (each): each is number => typeof each === 'number' && Number.isFinite(each) && each > 0,
      ) ?? (typeof entry === 'object' ? entry?.text_scale : undefined);
    largest = Math.max(
      largest,
      typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1,
    );
  }
  return largest || 1;
}

/**
 * The one record every to-do reader uses, once per configuration.
 *
 * Whether the YAML writes `toolbar.view_switcher_layouts` cannot be read from the merged
 * configuration, which fills the default in, so it is read from `raw`. A card in the full-size
 * overlay takes its opener's record from its frame, and has none without one, whatever its own
 * configuration says.
 *
 * @param raw - The configuration as written
 * @param merged - The configuration merged over the defaults
 * @param frame - The overlay's frame, for the card it holds
 * @returns The setup, {@link NO_TODOS} for a card without a valid list
 */
export function resolveTodoSetup(
  raw: Readonly<Record<string, unknown>>,
  merged: Readonly<Types.Config>,
  frame?: { readonly todos?: OverlayTodos },
): TodoSetup {
  if (frame) return frame.todos?.setup ?? NO_TODOS;
  const lists = todoListIds(merged.todo_lists);
  if (lists.length === 0) return NO_TODOS;
  const kind: TodoKind = merged.entities?.length ? 'mixed' : 'todo-only';
  const written = isConfigBlock(raw.toolbar) ? raw.toolbar.view_switcher_layouts : undefined;
  const rawSwitcher = Array.isArray(written) ? (written as unknown[]) : undefined;
  const todos: Types.TodosConfig = isConfigBlock(merged.todos) ? merged.todos : {};
  const view: unknown = merged.view;
  // `todos.view_in: full_size` keeps the To-dos view for the card opened full size (backlog item
  // 464): the card itself offers no To-dos and never starts on it (`fullSizeReachable`).
  const fullSizeOnly = viewFullSizeOnly(merged);
  const startsOnTodos = kind === 'mixed' && view === 'todos' && !fullSizeOnly;
  const layout = (value: unknown) => DRAWN_VIEWS.includes(value as Types.EffectiveView);
  return {
    kind,
    lists,
    onCalendarDays: listsOnCalendarDays(merged.todo_lists),
    startsOnTodos,
    returnLayout: (layout(view)
      ? view
      : (view === 'todos' && rawSwitcher?.find(layout)) || 'list') as Types.EffectiveView,
    rawSwitcher,
    reachable:
      kind === 'todo-only' ||
      (!fullSizeOnly && (startsOnTodos || !rawSwitcher || rawSwitcher.includes('todos'))),
    sidebar: todos.sidebar === 'open' || todos.sidebar === 'closed' ? todos.sidebar : 'auto',
    sidebarMode: todos.sidebar_mode === 'today' ? 'today' : 'lists',
    sidebarWidth: fixedSidebarWidth(todos.sidebar_width),
  };
}

/**
 * Whether `todos.view_in` keeps the To-dos view for the card opened full size (`full_size`), so
 * the card itself offers none (backlog item 464).
 *
 * @param merged - The configuration merged over the defaults
 * @returns `true` under `full_size`
 */
export function viewFullSizeOnly(merged: Readonly<Pick<Types.Config, 'todos'>>): boolean {
  return isConfigBlock(merged.todos) && merged.todos.view_in === 'full_size';
}

/**
 * Whether the card opened full size offers the To-dos view where its `overlay:` block writes no
 * switcher of its own: where the card does, and on a card with a calendar whose `todos.view_in` keeps
 * the view for the full-size card (`full_size`), there, whatever the card's own switcher lists.
 *
 * @param merged - The configuration merged over the defaults
 * @param setup - The card's setup
 * @returns `true` where the full-size card offers it
 */
export function fullSizeReachable(
  merged: Readonly<Pick<Types.Config, 'todos'>>,
  setup: TodoSetup,
): boolean {
  return setup.reachable || (setup.kind === 'mixed' && viewFullSizeOnly(merged));
}

/**
 * Every id the filter can hide: the legend's calendars, then every configured list. A list also
 * named under `entities:` is offered once, as a list, which is how the card reads it.
 *
 * @param calendars - The legend's calendar ids (`Legend.legendCalendarIds`)
 * @param setup - The card's setup
 * @returns The ids, calendars first, each once
 */
export function filterableIds(calendars: ReadonlyArray<string>, setup: TodoSetup): string[] {
  if (setup.lists.length === 0) return [...calendars];
  const lists = new Set(setup.lists);
  return [...calendars.filter((id) => !lists.has(id)), ...setup.lists];
}

/** The narrowest card the sidebar docks on, in CSS pixels. */
export const DOCK_MIN_WIDTH = 720;

/**
 * How far past its line the dock's rule must hold before the sidebar docks, so a card resting at
 * the line does not flicker; it leaves as soon as the rule fails.
 */
export const DOCK_HYSTERESIS = 4;

/** The sidebar's width and the gap after it, at a card width (spec §6.2). */
export function sidebarWidth(cardPx: number): number {
  return Math.min(320, Math.max(256, Math.floor(0.29 * cardPx)));
}

/**
 * The greatest width the active pane can spare. The rail and Month leave two 16 px
 * outer insets and a 16 px gap; List's dock uses an 8 px gap within its own insets.
 * Columns and Grid use the same card-equivalent width as their layout fitter.
 */
export function sidebarWidthLimit(
  cardPx: number,
  view: Types.EffectiveView | 'todos',
  keeps?: (calendarPx: number) => boolean,
): number {
  let limit = Math.min(SIDEBAR_MAX_WIDTH, Math.floor(cardPx * 0.45));
  if (view === 'list') limit = Math.min(limit, Math.floor(cardPx - 40 - 400));
  if (view === 'todos' || view === 'month') limit = Math.min(limit, Math.floor(cardPx - 48 - 360));
  let low = SIDEBAR_MIN_WIDTH;
  if (!keeps || limit <= low || keeps(calendarWidth(cardPx, limit))) return Math.max(low, limit);
  while (low < limit) {
    const next = Math.ceil((low + limit) / 2);
    if (keeps(calendarWidth(cardPx, next))) low = next;
    else limit = next - 1;
  }
  return low;
}

/**
 * The calendar column's width beside a docked sidebar, its card-equivalent width, so every width
 * rule of the layouts applies to it unchanged.
 *
 * @param cardPx - The card's width
 * @param width - The width of the sidebar, automatic unless supplied
 * @returns The calendar column's width
 */
export function calendarWidth(cardPx: number, width = sidebarWidth(cardPx)): number {
  return cardPx - width - 16;
}

/**
 * Whether the sidebar docks at a card width: from {@link DOCK_MIN_WIDTH}, and only where the
 * calendar keeps its layout at the calendar column's width, as the layout's own live fit says
 * (`keeps`). It enters where the rule holds {@link DOCK_HYSTERESIS} pixels narrower, and leaves
 * where it fails.
 *
 * @param cardPx - The card's width
 * @param keeps - Whether the layout keeps its form at a calendar column this wide
 * @param docked - Whether the sidebar docks now
 * @param baseline - The card's width setting, never a browser override
 * @returns Whether it docks
 */
export function dockFits(
  cardPx: number,
  keeps: (calendarPx: number) => boolean,
  docked: boolean,
  baseline?: number,
): boolean {
  if (cardPx < DOCK_MIN_WIDTH) return false;
  const calendar = calendarWidth(cardPx, baseline);
  return keeps(docked ? calendar : calendar - DOCK_HYSTERESIS);
}

/**
 * The fewest days Columns and Grid keep beside a sidebar that `auto` opens, or their whole range
 * where it is shorter. Fewer, and the sidebar starts closed, so docking does not halve a week on
 * a portrait tablet; the sidebar button still opens it (backlog item 663).
 */
export const AUTO_DOCK_MIN_DAYS = 3;

/**
 * Whether the sidebar shows where it docks (spec §6.3): the device's own choice while `◧` is
 * drawn, else the author's policy. `auto` opens it except on a Month card under 1,000 px
 * (`monthFrom`), and on a Columns or Grid card only where the calendar beside it keeps
 * {@link AUTO_DOCK_MIN_DAYS} days, or on a List only where its days keep the columns they run in
 * (`roomy`), each with the dock's hysteresis.
 *
 * @param setup - The card's to-do setup
 * @param view - The layout drawn
 * @param cardPx - The card's width
 * @param stored - The device's choice, read only while `◧` is drawn
 * @param open - Whether it shows now
 * @param roomy - Whether Columns or Grid keeps {@link AUTO_DOCK_MIN_DAYS} days at a calendar
 *   column this wide, or List its columns; unasked for a month
 * @param baseline - The card's width setting, never a browser override
 * @param monthFrom - From which width a Month card opens it by itself
 * @returns Whether it shows
 */
export function sidebarOpens(
  setup: TodoSetup,
  view: Types.EffectiveView,
  cardPx: number,
  stored: boolean | undefined,
  open: boolean,
  roomy: (calendarPx: number) => boolean = () => true,
  baseline?: number,
  monthFrom = 1000,
): boolean {
  if (stored !== undefined) return stored;
  if (setup.sidebar !== 'auto') return setup.sidebar === 'open';
  // Year wants all the width there is; its button opens the lists beside it.
  if (view === 'year') return false;
  if (view !== 'month') {
    const calendar = calendarWidth(cardPx, baseline);
    return roomy(open ? calendar : calendar - DOCK_HYSTERESIS);
  }
  return cardPx >= (open ? monthFrom : monthFrom + DOCK_HYSTERESIS);
}
