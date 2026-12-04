/**
 * How many rows each block of the sidebar draws (spec §6.6, R2-2): no fixed cap, the rows filling
 * the room the sidebar has. Both modes share the room max-min fairly with a floor per block, so
 * a short list or section takes only what it holds and the rest goes to those that hold more.
 * Lists mode's floor and Overdue's and Coming Up's in Today mode are `sidebar_min_rows`; Today
 * keeps every row it holds (`todayFloors`, backlog item 595).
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
  return fillFloors(
    held,
    held.map((count) => Math.min(minimum, count)),
    fits,
    over,
  );
}

/**
 * Today mode's floors (backlog item 595): Today keeps every row, so no height ever cuts it, and
 * comes first; Overdue and Coming Up each keep `sidebar_min_rows`, as a list does in Lists mode.
 * Each keeps no more than it holds.
 *
 * @param keys - Each block's key, in order: `overdue`, `today`, `coming`
 * @param held - Each block's item rows, in order
 * @param minimum - `todos.sidebar_min_rows`
 * @returns Each block's floor
 */
export function todayFloors(
  keys: ReadonlyArray<string>,
  held: ReadonlyArray<number>,
  minimum: number,
): number[] {
  return keys.map((key, at) => (key === 'today' ? held[at] : Math.min(held[at], minimum)));
}

/**
 * The max-min fair share above a floor per block: every block keeps its floor or all it holds, the
 * rows left raise the blocks below a common level to it, as evenly as whole rows allow, and
 * leftovers go to the earliest block at that level. A block whose floor is above the level keeps
 * its floor and takes nothing more. Everything fitting, every block draws everything; the floors
 * not fitting, every block draws its floor, nothing more, and the sidebar scrolls.
 *
 * @param held - Each block's item rows, in order
 * @param floors - Each block's floor, no more than it holds
 * @param fits - The item rows that fit
 * @param over - Whether the fixed chrome alone overflows
 * @returns Each block's rows
 */
export function fillFloors(
  held: ReadonlyArray<number>,
  floors: ReadonlyArray<number>,
  fits: number,
  over: boolean,
): Fill {
  if (held.length === 0) return { rows: [], scrolls: over };
  const total = held.reduce((sum, count) => sum + count, 0);
  if (total <= fits) return { rows: [...held], scrolls: over };
  if (floors.reduce((sum, count) => sum + count, 0) > fits)
    return { rows: [...floors], scrolls: true };
  const at = (level: number) =>
    held.map((count, block) => Math.max(floors[block], Math.min(count, level)));
  const share = (level: number) => at(level).reduce((sum, count) => sum + count, 0);
  // The largest level the room allows. It exists and is below the largest block, since the floors
  // fit and everything does not.
  let low = 0;
  let high = Math.max(...held);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (share(middle) <= fits) low = middle;
    else high = middle - 1;
  }
  const rows = at(low);
  let spare = fits - share(low);
  for (let block = 0; block < rows.length && spare > 0; block += 1) {
    if (rows[block] === low && held[block] > low) {
      rows[block] += 1;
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

/**
 * Each block a "+1 more" line would cut by one row draws that row instead (backlog item 625), as
 * a Month day's one free line holds its one to-do rather than "+1 more". The row takes the line's
 * place where it is no taller, or where the room the fill left holds the difference; otherwise it
 * takes a row from a block that stays cut short, the latest with the most hidden first and never
 * under the minimum, which frees a row's height for a line's. Room a shorter row leaves goes to
 * the blocks still cut short, a row at a time. So no block says "+1 more" while the room could
 * show what it hides, no room a row fits in is left while a block is cut short, and the sidebar
 * shows more rows, not fewer. Earliest blocks first.
 *
 * @param held - Each block's item rows, in order
 * @param rows - Each block's rows from the fill
 * @param spare - The room the fill left, its "+N more" lines already taken out
 * @param row - An item row's height
 * @param line - A "+N more" line's height
 * @param least - The rows a block keeps at the least, where it holds them: one for every block, or
 *   each block's own, as Today mode's floors (backlog item 595)
 * @returns Each block's rows
 */
export function showLoneRows(
  held: ReadonlyArray<number>,
  rows: ReadonlyArray<number>,
  spare: number,
  row: number,
  line: number,
  least: number | ReadonlyArray<number>,
): number[] {
  const floor = (at: number) => (typeof least === 'number' ? least : least[at]);
  const shown = [...rows];
  let left = spare;
  const lone = (at: number) => held[at] - shown[at] === 1;
  // Each change shows a row or draws one line fewer, so it ends.
  for (let changed = true; changed;) {
    changed = false;
    for (let at = 0; at < shown.length; at += 1) {
      if (!lone(at)) continue;
      // A row no taller than the line only frees room, so it takes the line's place even where
      // the sidebar already scrolls.
      if (row > line && left < row - line) {
        // A donor stays cut short, so its line is already counted; one cut by one would be cut
        // by two, so those come last.
        let donor = -1;
        for (let other = shown.length - 1; other >= 0; other -= 1) {
          if (other === at || shown[other] <= floor(other) || shown[other] >= held[other]) continue;
          const hidden = held[other] - shown[other];
          if (donor < 0 || hidden > held[donor] - shown[donor]) donor = other;
        }
        if (donor < 0 || left + row < row - line) continue;
        shown[donor] -= 1;
        left += row;
      }
      shown[at] += 1;
      left -= row - line;
      changed = true;
    }
    // A row shorter than its line leaves room once its line goes, which a block still cut short
    // takes, the one showing fewest first, as the fill shares; it may leave that block lone.
    if (left >= row) {
      let taker = -1;
      for (let at = 0; at < shown.length; at += 1) {
        if (held[at] - shown[at] < 2) continue;
        if (taker < 0 || shown[at] < shown[taker]) taker = at;
      }
      if (taker >= 0) {
        shown[taker] += 1;
        left -= row;
        changed = true;
      }
    }
  }
  return shown;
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

/** The block growth and any transparent space it leaves below the last block. */
export interface Fit extends Growth {
  readonly tail: number;
}

/** Nothing grows: the sidebar before it is measured. */
export const NO_FIT: Fit = Object.freeze({ row: 0, head: 0, gap: 0, foot: 0, tail: 0 });

/**
 * The room the fill left, shared out (backlog item 605). The fill counts rows at their least
 * height, so the room it leaves never shows one more; it goes to the rows, headers and gaps
 * instead. Each part takes the same share of its growth budget, up to the budget itself, so
 * reducing spare room never switches to a larger budget. Extra room stays below the last block
 * while the panel still reaches the foot. Each growth is rounded down to whole pixels, and a
 * pixel is kept back so the blocks never overflow the measured room.
 *
 * The old header and foot top-up could make either shrink as a row or gap crossed its next
 * pixel (backlog item 694). Keep those pixels below the last block instead, so the scroll
 * extent does not change on fractional browser measurements.
 *
 * @param height - The scroller's height
 * @param used - What the drawn blocks take at their least: headers, rows, status rows and lines
 * @param blocks - How many blocks are drawn
 * @param rows - How many item rows are drawn, across every block
 * @param growth - Each part's growth in full
 * @returns Each part's whole-pixel growth and the rounding space below the last block
 */
export function fit(
  height: number,
  used: number,
  blocks: number,
  rows: number,
  growth: Growth,
): Fit {
  const whole = blocks * (growth.head + growth.gap + growth.foot) + rows * growth.row;
  const spare = height - used - 1;
  if (blocks === 0 || whole <= 0 || spare <= 0) return NO_FIT;
  if (spare >= whole) return { ...growth, tail: 0 };
  const share = spare / whole;
  const give = {
    row: Math.floor(share * growth.row),
    head: Math.floor(share * growth.head),
    gap: Math.floor(share * growth.gap),
    foot: Math.floor(share * growth.foot),
  };
  const grown = blocks * (give.head + give.gap + give.foot) + rows * give.row;
  const roundingPerBlock = Math.floor((spare - grown) / blocks);
  const footTopUp = Math.min(Math.ceil(roundingPerBlock / 2), growth.foot - give.foot);
  const headTopUp = Math.min(roundingPerBlock - footTopUp, growth.head - give.head);
  return { ...give, tail: blocks * (footTopUp + headTopUp) };
}
