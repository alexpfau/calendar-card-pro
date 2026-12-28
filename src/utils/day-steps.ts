/**
 * How far ‹ and › go in days listed one under another, where they are higher than the room they scroll
 * in: › to the first day not wholly in view, ‹ until what was cut off or hidden above is, so that no day
 * is ever stepped over. Heights alone; `rendering/step-scroll.ts` reads and scrolls them.
 */

/** Something in the list, or what of the list is in view, in pixels from the list's own top. */
export interface Span {
  readonly from: number;
  readonly to: number;
}

/** A day, with the rows a step may stop at inside one too tall for the room. */
export interface DaySpan extends Span {
  readonly rows?: () => ReadonlyArray<Span & { readonly key?: string }>;
}

/** What one position may differ from another by and still be the same, as positions are rounded. */
const SAME = 1;

/** How much of a day's start may be cut off with nothing of it lost: the room over its first line. */
export const SLACK = 4;

/**
 * The day a height of the list falls in, by its place among them.
 *
 * @param tops - Where each day begins, and after the last where it ends
 * @param y - The height
 * @returns The last day that begins there or before, or the first
 */
export function dayAt(tops: ReadonlyArray<number>, y: number): number {
  let index = 0;
  for (let from = 0, to = tops.length - 2; from <= to;) {
    const middle = (from + to) >> 1;
    if (tops[middle] <= y) {
      index = middle;
      from = middle + 1;
    } else {
      to = middle - 1;
    }
  }
  return index;
}

/**
 * Where › leads. Always on, by a good part of the room at least where a day is taller than it.
 *
 * @param days - The days, in order
 * @param view - What of them is in view
 * @param keep - How much at the top of what is in view is covered inside a tall day
 * @returns Where what is in view then begins, or Infinity where every day has been in view
 */
export function stepOn(days: ReadonlyArray<DaySpan>, view: Span, keep: number): number {
  const next = days.find(({ to }) => to > view.to + SAME);
  if (!next) return Infinity;
  if (next.from > view.from + SAME) return next.from;
  const room = view.to - view.from;
  const row = next.rows?.().find(({ to }) => to > view.to + SAME);
  if (row && row.from - keep >= view.from + room / 3) return row.from - keep;
  // One that is nearly as tall as the room has begun by now, and goes on.
  return Math.max(view.to - keep, view.from + room / 2);
}

/**
 * Where ‹ leads. Always back, on the same terms.
 *
 * @param days - The days, in order
 * @param view - What of them is in view
 * @param keep - How much at the top of what is in view is covered inside a tall day
 * @param start - Where what is in view begins at the list's own top
 * @returns Where what is in view then begins
 */
export function stepBack(
  days: ReadonlyArray<DaySpan>,
  view: Span,
  keep: number,
  start = 0,
): number {
  const room = view.to - view.from;
  let to = days.findIndex((day) => day.to > view.from + SAME);
  if (to < 0) to = days.length - 1;
  // One cut at the top is the first to come whole.
  if (days[to] && days[to].from >= view.from - SLACK) to -= 1;
  if (to < 0) return start;
  const last = days[to];
  let end = last.to;
  if (last.to - last.from > room) {
    // The last row that was cut off or stood under the fade there comes whole, if it can.
    const cut = last.rows?.().filter(({ from }) => from < view.from + keep - SAME);
    const row = cut?.[cut.length - 1];
    end =
      row && row.to - room <= view.from - room / 3 ? row.to : view.from + Math.min(keep, room / 2);
    end = Math.min(last.to, end);
  }
  if (end - last.from > room) return end - room;
  while (to > 0 && end - days[to - 1].from <= room) to -= 1;
  // With what stands over the first one, if that fits as well.
  return to === 0 && end - start <= room ? start : days[to].from;
}
