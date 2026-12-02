/**
 * The sidebar's two densities (backlog item 605): `default`, the one every card starts with, and
 * `compact`, smaller text on tighter rows for a card with many to-dos. Each is a set of least sizes,
 * which its stylesheet holds (`styles.ts`, `.todo-sb` and `.todo-sb.density-compact`), and how far
 * each part may grow where the sidebar has room to spare, which is here, as the plan shares the room
 * out in whole pixels (`fill.ts` › `fit`). The stylesheet adds these to its least sizes, so the two
 * never restate each other's numbers.
 */

import type * as Types from '../config/types';

/** How far each part grows in full: one-line rows, two-line rows, headers, gaps and feet. */
export interface DensityGrowth {
  readonly row: number;
  readonly row2: number;
  readonly head: number;
  readonly gap: number;
  readonly foot: number;
}

/**
 * Each density's growth in full. `default` opens from rows of 32 px to 40, two-line rows from 38 to
 * 48, headers from 32 to 44 and the gap between blocks from 6 to 12; `compact` from 28 to 36, 32 to
 * 44, 32 to 40 and 6 to 10.
 */
export const SIDEBAR_GROWTH: Readonly<Record<Types.TodoSidebarDensity, DensityGrowth>> = {
  default: { row: 8, row2: 10, head: 12, gap: 6, foot: 4 },
  compact: { row: 8, row2: 12, head: 8, gap: 4, foot: 4 },
};

/**
 * A card's density, as its `todos:` block resolves it.
 *
 * @param todos - The resolved block
 * @returns The density
 */
export function densityOf(
  todos: Readonly<Pick<Types.TodosConfig, 'sidebar_density'>>,
): Types.TodoSidebarDensity {
  return todos.sidebar_density === 'compact' ? 'compact' : 'default';
}

/**
 * The custom properties the author's style members set, on the sidebar and on the rail alike, each
 * only where it is set: the stylesheet's density sizes and inks stand wherever it is not. A value
 * holding `;`, `{` or `}` never reaches here (`config.ts` › `styleValue`), so none can add a
 * declaration of its own to the attribute `styleMap` writes on a first draw.
 *
 * @param todos - The resolved block
 * @returns The properties
 */
export function densityStyle(
  todos: Readonly<Pick<Types.TodosConfig, Types.TodoSidebarStyleKey>>,
): Record<string, string | undefined> {
  return {
    '--todo-sb-name-size': todos.sidebar_list_name_font_size,
    '--todo-sb-name-color': todos.sidebar_list_name_color,
    '--todo-sb-title-size': todos.sidebar_todo_font_size,
    '--todo-sb-title-color': todos.sidebar_todo_color,
    '--todo-sb-meta-size': todos.sidebar_secondary_font_size,
    '--todo-sb-meta-color': todos.sidebar_secondary_color,
    '--todo-sb-row-height': todos.sidebar_row_height,
  };
}
