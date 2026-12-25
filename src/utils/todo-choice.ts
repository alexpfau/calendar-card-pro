/**
 * What a device can choose for a card's to-dos, and which of it the card reads before `todos.js`
 * arrives. It is kept with every other choice (`device-choices.ts`), written only on a viewer's
 * explicit choice, never while a card hydrates, restores, resizes or shows in the editor's preview
 * or the overlay.
 */

import type { TodoSortOrder } from '../config/types';

/** Explicit list-page sort choices, keyed by to-do entity ID. */
export type TodoListSorts = Readonly<Partial<Record<string, TodoSortOrder>>>;

/** What a device remembers for one card's to-dos (spec §8.8). */
export interface TodoChoice {
  /** The body the card shows. */
  surface?: 'calendar' | 'todos';
  /** Whether the sidebar is open, read only while the sidebar button is drawn. */
  sidebarOpen?: boolean;
  sidebarMode?: 'lists' | 'today';
  /** The block the List Switcher shows alone, by its key (`list:` or `profile:` and an id); All, absent. */
  sidebarList?: string;
  /** The To-dos view's destination: `today`, `scheduled`, `all`, `completed` or `list:` and an id. */
  destination?: string;
  listSorts?: TodoListSorts;
  /** The add form's mode. */
  add?: 'event' | 'todo';
}

/** What a member may hold, by member; a member holding anything else is not read. */
export type ChoiceMembers = { readonly [K in keyof TodoChoice]?: (value: unknown) => boolean };

/**
 * The members the card reads before `todos.js` arrives: the body and the sidebar. `todos.js` reads the rest with its own table (`todos/choice.ts`).
 */
export const EAGER_MEMBERS: ChoiceMembers = {
  surface: (value) => value === 'calendar' || value === 'todos',
  sidebarOpen: (value) => typeof value === 'boolean',
};
