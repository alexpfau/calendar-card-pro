/**
 * To-do lists in the card's configuration: which lists a card names, what its `todos:` block
 * asks for, and the one record every to-do reader takes them from (`TodoSetup`).
 *
 * Eager, as every card runs it, so it is kept small. A card without a valid list gets
 * {@link NO_TODOS}, a frozen record no other member of which is read, and nothing else here runs
 * for it: no warning, no read of `hass`, nothing kept. The merged configuration is never changed
 * on such a card, nor stripped of `todo_lists`, `todos` or `overlay` on any card, because
 * `hass-relevance.ts` › `configEntityIds` walks every entity-shaped string in it, and removing one
 * would change what a card watches. Readers take the normalized lists from the setup instead.
 */

import type * as Types from './types';
import { VIEWS } from './views';
import * as Helpers from '../utils/helpers';
import * as Logger from '../utils/logger';

/**
 * The to-do options' defaults: the `todo_lists` and `todos` keys, and the toolbar's `todos`.
 *
 * Kept here rather than in `DEFAULT_CONFIG`, deliberately. Merged into every card, they would
 * change the configuration of cards without lists: the editor writes default keys in their
 * order, so a YAML holding `todo_lists: []` would come back reordered, and a toolbar block's new
 * default member would change what minimizing keeps. Every reader takes them from here, and
 * `check-docs.mjs` reconciles them with the reference as it does `DEFAULT_CONFIG`.
 */
export const TODO_DEFAULTS = {
  todo_lists: undefined,
  todos: {
    show_completed: true,
    sidebar: 'auto',
    sidebar_mode: 'lists',
    sidebar_min_rows: 2,
    allow_edit: true,
    allow_delete: true,
  },
  toolbar: {
    todos: true,
  },
} as const;

/**
 * The to-do surfaces built so far. Each landing of the feature adds the one it draws, and tests
 * widen the set to reach seams whose surface is not drawn yet; it goes once every surface is.
 * While it is empty a card with lists behaves as one without: nothing is loaded or drawn for it.
 */
export const TODO_SURFACES = new Set<'view' | 'sidebar' | 'calendar' | 'filter' | 'move'>();

/** A card's kind, from its configuration alone. */
export type TodoKind = 'none' | 'mixed' | 'todo-only';

/**
 * The `todos:` block, resolved member by member, with the YAML's own names. Its `allow_edit` and
 * `allow_delete` are the lock; the full-size overlay's card takes its opener's whole setup, so its
 * lock is its opener's and nothing in `overlay:` can widen it.
 */
export type ResolvedTodos = Readonly<Required<Types.TodosConfig>>;

/** What every to-do reader takes a card's lists and choices from. */
export interface TodoSetup {
  readonly kind: TodoKind;
  readonly lists: ReadonlyArray<Types.TodoListConfig>;
  readonly todos: ResolvedTodos;
  /** `view: todos` on a card with calendars: it starts on the To-dos view. */
  readonly startsOnTodos: boolean;
  /** The layout a calendar choice returns to. */
  readonly returnLayout: Types.EffectiveView;
  /**
   * `toolbar.view_switcher_layouts` as the YAML writes it, where it writes a list, an empty one
   * included: its order, and members the card cannot draw, kept.
   */
  readonly rawSwitcher?: ReadonlyArray<unknown>;
  /** Whether the To-dos view is reachable on this card. */
  readonly reachable: boolean;
}

/**
 * What a card with lists hands the full-size overlay's card (`OverlayFrame.todos`), which takes
 * its to-do state from it alone: the overlay's own `todo_lists`, `todos` and `toolbar.todos` are
 * never read, so an overlay can neither add lists nor widen the lock.
 */
export interface OverlayTodos {
  /** The opener's setup: its lists, block, lock and kind. */
  readonly setup: TodoSetup;
  /** The dashboard card that owns the overlay's check-offs. */
  readonly openerCardId: string;
  /** The opener's body. */
  readonly surface: 'calendar' | 'todos';
  /** The opener's To-dos destination. */
  readonly destination: string;
  readonly sidebarOpen: boolean;
  readonly sidebarMode: Types.TodoSidebarMode;
  readonly railOpen: boolean;
  readonly addMode: 'event' | 'todo';
  /** The lists the opener's filter hides. */
  readonly hiddenLists: ReadonlyArray<string>;
}

/** The setup of a card without a valid to-do list. Nothing else of it is ever read. */
export const NO_TODOS: TodoSetup = Object.freeze({
  kind: 'none',
  lists: [],
  todos: TODO_DEFAULTS.todos,
  startsOnTodos: false,
  returnLayout: 'list',
  reachable: false,
});

const TODO_ID = /^todo\.[a-z0-9_]+$/;

/** Non-empty text, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/**
 * The lists `todo_lists` names, normalized: each entry an object, its entity a `todo.*` id, the
 * first of a repeated entity kept. Absent, `null` or `[]` is no list; a single string is one, and
 * any other value that is no list is ignored. An entry without a valid entity is dropped, and a
 * member of the wrong type reads as its default, each with a warning.
 *
 * @param value - `todo_lists` as written
 * @param report - Whether to warn; the editor only asks
 * @returns The lists, in the order written
 */
export function normalizeTodoLists(value: unknown, report = true): Types.TodoListConfig[] {
  const lists: Types.TodoListConfig[] = [];
  const warn = (message: string, about: unknown) => report && Logger.warn(message, about);
  const items = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  if (value != null && items.length === 0 && !Array.isArray(value))
    warn('todo_lists is no list:', value);
  for (const item of items as unknown[]) {
    const entry: Types.TodoListEntry =
      typeof item === 'string' ? { entity: item } : Helpers.isConfigBlock(item) ? item : {};
    const { entity, name, color, show_in_calendar: onDays } = entry;
    if (typeof entity !== 'string' || !TODO_ID.test(entity)) {
      warn('todo_lists entry names no todo.* entity:', item);
    } else if (!lists.some((list) => list.entity === entity)) {
      if (
        (name != null && !text(name)) ||
        (color != null && !text(color)) ||
        (onDays !== undefined && typeof onDays !== 'boolean')
      ) {
        warn('todo_lists entry reads a member as its default:', item);
      }
      lists.push({
        entity,
        name: text(name),
        color: text(color),
        show_in_calendar: onDays !== false,
      } satisfies Types.EveryMember<Types.TodoListConfig>);
    }
  }
  return lists;
}

/** The values each enumerated `todos:` member accepts; every other member is a boolean. */
const TODO_CHOICES: Readonly<Record<string, ReadonlyArray<unknown>>> = {
  sidebar: ['auto', 'open', 'closed'],
  sidebar_mode: ['lists', 'today'],
};

/**
 * The `todos:` block, member by member; a value of the wrong kind reads as the default, with a
 * warning, as `resolveToolbar` reads a typo. `sidebar_min_rows` is rounded down into 1 to 10.
 *
 * @param block - `todos` as written
 * @returns The block, resolved
 */
export function resolveTodos(block: unknown): ResolvedTodos {
  const written = (Helpers.isConfigBlock(block) ? block : {}) as Record<string, unknown>;
  const resolved: Record<string, unknown> = { ...TODO_DEFAULTS.todos };
  for (const key of Object.keys(resolved)) {
    const value = written[key];
    if (value === undefined) continue;
    const valid =
      key === 'sidebar_min_rows'
        ? typeof value === 'number' && Number.isFinite(value)
          ? Math.min(10, Math.max(1, Math.floor(value)))
          : undefined
        : (TODO_CHOICES[key] ?? [true, false]).includes(value)
          ? value
          : undefined;
    if (valid !== undefined) resolved[key] = valid;
    if (valid !== value) Logger.warn(`todos.${key} reads as ${String(resolved[key])}:`, value);
  }
  return resolved as ResolvedTodos;
}

/**
 * Whether a card has to-do lists: the one test every to-do branch takes.
 *
 * @param setup - The card's setup
 * @returns `true` for a card with a valid list
 */
export function hasTodoLists(setup: TodoSetup): boolean {
  return setup.kind !== 'none';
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
  const lists = normalizeTodoLists(merged.todo_lists);
  if (lists.length === 0) return NO_TODOS;
  const kind: TodoKind = merged.entities?.length ? 'mixed' : 'todo-only';
  const written = Helpers.isConfigBlock(raw.toolbar)
    ? raw.toolbar.view_switcher_layouts
    : undefined;
  const rawSwitcher = Array.isArray(written) ? (written as unknown[]) : undefined;
  const startsOnTodos = kind === 'mixed' && merged.view === ('todos' as never);
  const layout = (value: unknown) => VIEWS.includes(value as Types.EffectiveView);
  return {
    kind,
    lists,
    todos: resolveTodos(merged.todos),
    startsOnTodos,
    returnLayout: (layout(merged.view)
      ? merged.view
      : merged.view === ('todos' as never)
        ? (rawSwitcher?.find(layout) ?? 'list')
        : 'list') as Types.EffectiveView,
    rawSwitcher,
    reachable:
      kind === 'todo-only' || startsOnTodos || !rawSwitcher || rawSwitcher.includes('todos'),
  };
}

/**
 * Every id the filter can hide: the legend's calendars, then every configured list.
 *
 * @param calendars - The legend's calendar ids (`Legend.legendCalendarIds`)
 * @param setup - The card's setup
 * @returns The ids, calendars first
 */
export function filterableIds(calendars: ReadonlyArray<string>, setup: TodoSetup): string[] {
  return [...calendars, ...setup.lists.map((list) => list.entity)];
}
