/**
 * Every member of the to-do choice store and what it may hold, for `todos.js`, which reads the
 * ones the card does not: the sidebar's mode and list, the To-dos view's destination, and the add form's
 * mode (spec §8.8). The card reads its own three with a table of its own
 * (`utils/todo-choice.ts`), so these validators stay out of the eager file.
 */

import { TODO_SORT_ORDERS } from './config';
import { isTodoListId } from './id';
import type { ChoiceMembers } from '../utils/todo-choice';

export const TODO_CHOICE_MEMBERS: Required<ChoiceMembers> = {
  surface: (value) => value === 'calendar' || value === 'todos',
  sidebarOpen: (value) => typeof value === 'boolean',
  sidebarMode: (value) => value === 'lists' || value === 'today',
  sidebarList: (value) => typeof value === 'string',
  hiddenLists: (value) => Array.isArray(value) && value.every((id) => typeof id === 'string'),
  destination: (value) => typeof value === 'string',
  listSorts: (value) =>
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([id, order]) => isTodoListId(id) && TODO_SORT_ORDERS.some((each) => each === order),
    ),
  add: (value) => value === 'event' || value === 'todo',
};
