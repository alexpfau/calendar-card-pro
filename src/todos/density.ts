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
 * Whether a density can step one of the card's font sizes, as its stylesheet does with `calc()`: a
 * length, a percentage, or a function of them such as `calc()` or `clamp()`. A keyword (`large`,
 * `smaller`, `inherit`) cannot be, and stepped it would be invalid where the text reads it, which
 * then inherits its parent's size instead; nor can a `var()` or `env()`, whose value is not known
 * here, or a number without a unit, which is no font size. Unset is the stylesheet's own default,
 * a length.
 *
 * @param size - The card's `event_font_size` or `time_font_size`, as the card holds it
 * @returns Whether the density's step applies
 */
export function stepsFontSize(size: unknown): boolean {
  if (size === undefined || size === null) return true;
  if (typeof size !== 'string') return false;
  const bare = size
    .replace(/\s*!\s*important\s*$/i, '')
    .trim()
    .toLowerCase();
  if (bare === '') return true;
  if (/(?:^|[^\w-])(?:var|env|attr)\(/.test(bare)) return false;
  return /^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?(?:[a-z]+|%)$/.test(bare) || /^[a-z-]+\(/.test(bare);
}

/**
 * A text size the density takes from the card: unset where the density can step the card's size,
 * so the stylesheet's step stands, and otherwise the card's size as it is, unstepped.
 *
 * @param size - The card's size
 * @param property - The custom property the card writes it to
 * @returns The value, or undefined
 */
const unstepped = (size: unknown, property: string): string | undefined =>
  stepsFontSize(size) ? undefined : `var(${property})`;

/**
 * The custom properties the author's style members set, on the sidebar and on the rail alike, each
 * only where it is set: the stylesheet's density sizes and inks stand wherever it is not. Where the
 * card's own event or time size is one the density cannot step ({@link stepsFontSize}), the to-dos'
 * titles or their secondary text take it as it is. A value holding `;`, `{` or `}` never reaches
 * here (`config.ts` › `styleValue`), so none can add a declaration of its own to the attribute
 * `styleMap` writes on a first draw.
 *
 * @param todos - The resolved block
 * @param card - The card's configuration, for its event and time sizes
 * @returns The properties
 */
export function densityStyle(
  todos: Readonly<Pick<Types.TodosConfig, Types.TodoSidebarStyleKey>>,
  card: Readonly<Pick<Types.Config, 'event_font_size' | 'time_font_size'>>,
): Record<string, string | undefined> {
  return {
    '--todo-sb-name-size': todos.sidebar_list_name_font_size,
    '--todo-sb-name-color': todos.sidebar_list_name_color,
    '--todo-sb-title-size':
      todos.sidebar_todo_font_size ??
      unstepped(card.event_font_size, '--calendar-card-font-size-event'),
    '--todo-sb-title-color': todos.sidebar_todo_color,
    '--todo-sb-meta-size':
      todos.sidebar_secondary_font_size ??
      unstepped(card.time_font_size, '--calendar-card-font-size-time'),
    '--todo-sb-meta-color': todos.sidebar_secondary_color,
    '--todo-sb-row-height': todos.sidebar_row_height,
  };
}
