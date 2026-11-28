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
import { VIEWS } from './views';
import { isConfigBlock } from '../utils/helpers';

/**
 * The to-do surfaces built so far. Each landing of the feature adds the one it draws, and tests
 * widen the set to reach seams whose surface is not drawn yet; it goes once every surface is.
 * While it is empty a card with lists behaves as one without: nothing is loaded or drawn for it.
 */
export const TODO_SURFACES = new Set<'view' | 'sidebar' | 'calendar' | 'filter' | 'move'>();

/** A card's kind, from its configuration alone. */
export type TodoKind = 'none' | 'mixed' | 'todo-only';

/** What every to-do reader takes a card's lists and choices from, before `todos.js` and after. */
export interface TodoSetup {
  readonly kind: TodoKind;
  /** The lists' entity ids, in the order written, each once. */
  readonly lists: ReadonlyArray<string>;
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
}

/**
 * What a card with lists hands the full-size overlay's card (`OverlayFrame.todos`), which takes
 * its to-do state from it alone: the overlay's own `todo_lists`, `todos` and `toolbar.todos` are
 * never read, so an overlay can neither add lists nor widen the lock.
 */
export interface OverlayTodos {
  /** The opener's setup. */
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
  startsOnTodos: false,
  returnLayout: 'list',
  reachable: false,
  sidebar: 'auto',
  sidebarMode: 'lists',
});

const TODO_ID = /^todo\.[a-z0-9_]+$/;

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
    if (typeof id === 'string' && TODO_ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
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
  const lists = todoListIds(merged.todo_lists);
  if (lists.length === 0) return NO_TODOS;
  const kind: TodoKind = merged.entities?.length ? 'mixed' : 'todo-only';
  const written = isConfigBlock(raw.toolbar) ? raw.toolbar.view_switcher_layouts : undefined;
  const rawSwitcher = Array.isArray(written) ? (written as unknown[]) : undefined;
  const todos: Types.TodosConfig = isConfigBlock(merged.todos) ? merged.todos : {};
  const view: unknown = merged.view;
  const startsOnTodos = kind === 'mixed' && view === 'todos';
  const layout = (value: unknown) => VIEWS.includes(value as Types.EffectiveView);
  return {
    kind,
    lists,
    startsOnTodos,
    returnLayout: (layout(view)
      ? view
      : (view === 'todos' && rawSwitcher?.find(layout)) || 'list') as Types.EffectiveView,
    rawSwitcher,
    reachable:
      kind === 'todo-only' || startsOnTodos || !rawSwitcher || rawSwitcher.includes('todos'),
    sidebar: todos.sidebar === 'open' || todos.sidebar === 'closed' ? todos.sidebar : 'auto',
    sidebarMode: todos.sidebar_mode === 'today' ? 'today' : 'lists',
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
  return [...calendars, ...setup.lists];
}
