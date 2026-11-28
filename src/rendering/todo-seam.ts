/**
 * Where the layouts hand a day holding to-dos to `todos.js` (spec §4.1). The card composes its
 * days with the runtime's `composeTodoDays`, which only ever adds a `todos` member, and each
 * renderer draws a day through {@link aroundDay}: a day without to-dos, or any day before
 * `todos.js` arrives, takes the renderer's own path, untouched.
 */

import type { TemplateResult } from 'lit';

/** Which layout draws the day. */
export type TodoLayout = 'list' | 'column' | 'grid' | 'month' | 'month-narrow' | 'day-rows';

/** What `todos.js` draws a day holding to-dos with, around the layout's own markup for it. */
export interface TodoLeaves {
  day(
    layout: TodoLayout,
    todos: unknown,
    events: () => TemplateResult | typeof import('lit').nothing,
  ): TemplateResult;
}

let leaves: TodoLeaves | undefined;

/**
 * Sets the leaves, once `todos.js` is installed; every card on the page shares them.
 *
 * @param value - The runtime's leaves
 */
export function setTodoLeaves(value: TodoLeaves | undefined): void {
  leaves = value;
}

/**
 * A day as its layout draws it, through the leaves where it holds to-dos.
 *
 * @param layout - The layout
 * @param todos - The day's `todos`, as `composeTodoDays` attached them
 * @param events - The layout's own markup for the day
 * @returns The day
 */
export function aroundDay<T extends TemplateResult | typeof import('lit').nothing>(
  layout: TodoLayout,
  todos: unknown,
  events: () => T,
): T | TemplateResult {
  return todos && leaves ? leaves.day(layout, todos, events) : events();
}
