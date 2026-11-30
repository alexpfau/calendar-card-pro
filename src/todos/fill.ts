/**
 * How many rows each block of the sidebar draws (spec §6.6, R2-2): no fixed cap, the rows filling
 * the room the sidebar has. Lists mode shares the room max-min fairly with a minimum per list, so a
 * short list takes only what it holds and the rest goes to the lists that hold more; Today mode
 * fills by priority, Overdue and Today first and Coming Up from what is left.
 *
 * Pure: the sidebar measures the room and hands it here, never measuring the rows being planned.
 */

/** The room a sidebar has for item rows. */
export interface Room {
  /** Item rows that fit. */
  readonly rows: number;
  /** Whether the fixed chrome alone, headers and status rows, overflows the scroller. */
  readonly over: boolean;
}

/** How many item rows each block draws, and whether the sidebar scrolls. */
export interface Fill {
  readonly rows: ReadonlyArray<number>;
  readonly scrolls: boolean;
}

/**
 * The room for item rows in a scroller: its height, less every header and status row.
 *
 * @param height - The scroller's box height
 * @param headers - Each drawn block's header height, its gaps and padding included
 * @param statusRows - How many status rows are drawn, across every block
 * @param row - An item row's height, its gap included
 * @param statusRow - A status row's height, its gap included
 * @returns The room
 */
export function room(
  height: number,
  headers: ReadonlyArray<number>,
  statusRows: number,
  row: number,
  statusRow: number,
): Room {
  const left = height - headers.reduce((sum, header) => sum + header, 0) - statusRow * statusRows;
  return { rows: row > 0 ? Math.max(0, Math.floor(left / row)) : 0, over: left < 0 };
}

/**
 * Lists mode's max-min fair share: every block keeps its minimum or all it holds, the largest
 * share what is left as evenly as whole rows allow, and leftovers go to the earliest of them.
 * Everything fitting, every block draws everything; the minimums not fitting, every block draws
 * its minimum and the sidebar scrolls.
 *
 * @param held - Each block's item rows, in order
 * @param minimum - `todos.sidebar_min_rows`
 * @param fits - The item rows that fit
 * @param over - Whether the fixed chrome alone overflows
 * @returns Each block's rows
 */
export function fillLists(
  held: ReadonlyArray<number>,
  minimum: number,
  fits: number,
  over: boolean,
): Fill {
  if (held.length === 0) return { rows: [], scrolls: over };
  const total = held.reduce((sum, count) => sum + count, 0);
  if (total <= fits) return { rows: [...held], scrolls: over };
  const floors = held.map((count) => Math.min(minimum, count));
  if (floors.reduce((sum, count) => sum + count, 0) > fits) return { rows: floors, scrolls: true };
  const share = (level: number) => held.reduce((sum, count) => sum + Math.min(count, level), 0);
  // The largest level the room allows. It exists and is below the largest block, since the floors
  // fit and everything does not.
  let low = minimum;
  let high = Math.max(...held);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (share(middle) <= fits) low = middle;
    else high = middle - 1;
  }
  const rows = held.map((count) => Math.min(count, low));
  let spare = fits - share(low);
  for (let at = 0; at < rows.length && spare > 0; at += 1) {
    if (held[at] > rows[at]) {
      rows[at] += 1;
      spare -= 1;
    }
  }
  return { rows, scrolls: over };
}

/** Today mode's three sections' rows. */
export interface TodayFill {
  readonly overdue: number;
  readonly today: number;
  readonly comingUp: number;
  readonly scrolls: boolean;
}

/**
 * Today mode's priority fill: Overdue and Today are never cut; Coming Up takes what is left, and
 * nothing where what is left is under its minimum, keeping its heading.
 *
 * @param overdue - Overdue's item rows
 * @param today - Today's item rows
 * @param comingUp - Coming Up's item rows
 * @param minimum - `todos.sidebar_min_rows`
 * @param fits - The item rows that fit
 * @param over - Whether the fixed chrome alone overflows
 * @returns Each section's rows
 */
export function fillToday(
  overdue: number,
  today: number,
  comingUp: number,
  minimum: number,
  fits: number,
  over: boolean,
): TodayFill {
  const left = fits - overdue - today;
  return {
    overdue,
    today,
    comingUp: left < Math.min(minimum, comingUp) ? 0 : Math.min(comingUp, left),
    scrolls: over || overdue + today > fits,
  };
}

/**
 * A fill that leaves room for a "+N more" line under every block it cuts short (spec §6.4): fill,
 * take one line's height out of the room for each block left showing fewer rows than it holds,
 * and fill again, until a pass cuts no block the one before had not. Less room never gives a block
 * more rows, so the cut blocks only grow, and it settles within a pass per block.
 *
 * @param held - Each block's item rows, in order
 * @param fill - Each block's rows with this many pixels taken from the room
 * @param line - A "+N more" line's height
 * @returns Each block's rows
 */
export function fillWithMore(
  held: ReadonlyArray<number>,
  fill: (taken: number) => ReadonlyArray<number>,
  line: number,
): number[] {
  const cutBy = (rows: ReadonlyArray<number>) =>
    rows.filter((count, at) => count < held[at]).length;
  let cut = 0;
  let rows = fill(0);
  for (let pass = 0; pass < held.length; pass += 1) {
    const next = cutBy(rows);
    if (next <= cut) break;
    cut = next;
    rows = fill(cut * line);
  }
  return [...rows];
}
