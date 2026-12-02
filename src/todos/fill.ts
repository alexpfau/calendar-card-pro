/**
 * How many rows each block of the sidebar draws (spec §6.6, R2-2): no fixed cap, the rows filling
 * the room the sidebar has. Both modes share the room max-min fairly with a minimum per block, so
 * a short list or section takes only what it holds and the rest goes to those that hold more.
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
 * The max-min fair share, Lists mode's lists' and Today mode's sections' (backlog item 559): every
 * block keeps its minimum or all it holds, the largest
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

/** How much each part of a block grows where the sidebar has room to spare (backlog item 605). */
export interface Growth {
  /** Each item row. */
  readonly row: number;
  /** Each block's header. */
  readonly head: number;
  /** The gap under each block. */
  readonly gap: number;
  /** The room under each block's last row, inside it. */
  readonly foot: number;
}

/** What a sidebar's rows, headers and gaps grow by, and where its panel ends. */
export interface Fit {
  /** Each part's growth, in whole pixels. */
  readonly give: Growth;
  /** How far above the sidebar's foot its panel ends; 0 where it reaches it. */
  readonly panelEnd: number;
  /** Whether the panel ends early, which the next fit's margin reads. */
  readonly fitted: boolean;
}

/** Nothing grows and the panel reaches the foot: the sidebar before it is measured. */
export const NO_FIT: Fit = Object.freeze({
  give: Object.freeze({ row: 0, head: 0, gap: 0, foot: 0 }),
  panelEnd: 0,
  fitted: false,
});

/**
 * The least room a panel ending early leaves under it: this, or {@link FIT_SHARE} of the
 * sidebar's height where that is more. A panel that would stop shorter of the foot than this
 * reads as cut off rather than as fitting its lists, so it reaches the foot instead.
 */
export const FIT_MIN = 80;
export const FIT_SHARE = 0.15;
/** How far past that line the room must go before the panel changes, either way. */
export const FIT_MARGIN = 8;
/** The most a part grows where the panel reaches the foot: this many times its growth. */
export const FIT_MOST = 2;

/**
 * The room the fill left, shared out (backlog item 605). The fill counts rows at their least
 * height, so the room it leaves never shows one more; it goes to the rows, headers and gaps
 * instead, which grow together, each by the same share of its growth. Where even every part grown
 * in full would leave the line's room or more, each grows in full and the panel ends under the
 * last block, so a short list reads as a short list rather than as an empty column. Otherwise the
 * panel reaches the foot and the parts take the room exactly, up to {@link FIT_MOST} times their
 * growth, so no strip is left under the last block. Every growth is whole pixels, rounded down,
 * and a pixel is kept back, so the blocks never overflow the room their probes measured.
 *
 * Rounding each part down leaves a few pixels where the panel reaches the foot, a strip under the
 * last block of up to a pixel for every part drawn (backlog item 623). What it leaves is shared out
 * again, evenly, to each block's foot and header, half to the foot and the rest to the header,
 * each up to its most, so the strip under the last block is less than a pixel a block unless the
 * headers have grown to their most.
 *
 * @param height - The scroller's height
 * @param used - What the drawn blocks take at their least: headers, rows, status rows and lines
 * @param blocks - How many blocks are drawn
 * @param rows - How many item rows are drawn, across every block
 * @param growth - Each part's growth in full
 * @param fitted - Whether the panel ended early last time
 * @returns The fit
 */
export function fit(
  height: number,
  used: number,
  blocks: number,
  rows: number,
  growth: Growth,
  fitted: boolean,
): Fit {
  const whole = blocks * (growth.head + growth.gap + growth.foot) + rows * growth.row;
  const spare = height - used - 1;
  if (blocks === 0 || whole <= 0 || spare <= 0) return NO_FIT;
  const line = Math.max(FIT_MIN, FIT_SHARE * height) + (fitted ? -FIT_MARGIN : FIT_MARGIN);
  const ends = spare - whole >= line;
  const share = ends ? 1 : Math.min(FIT_MOST, spare / whole);
  let give: Growth = {
    row: Math.floor(share * growth.row),
    head: Math.floor(share * growth.head),
    gap: Math.floor(share * growth.gap),
    foot: Math.floor(share * growth.foot),
  };
  let grown = blocks * (give.head + give.gap + give.foot) + rows * give.row;
  if (!ends) {
    const each = Math.floor((spare - grown) / blocks);
    const foot = Math.max(0, Math.min(Math.ceil(each / 2), FIT_MOST * growth.foot - give.foot));
    const head = Math.max(0, Math.min(each - foot, FIT_MOST * growth.head - give.head));
    give = { ...give, foot: give.foot + foot, head: give.head + head };
    grown = blocks * (give.head + give.gap + give.foot) + rows * give.row;
  }
  return { give, panelEnd: ends ? Math.floor(spare + 1 - grown) : 0, fitted: ends };
}
