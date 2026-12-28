/**
 * How the days of a List that scrolls on without an end fill its columns: outward from a row that
 * always starts one, forward down and on into the next column, backward up and on into the one before.
 *
 * Every column is settled by its own rows and by the next one that no longer fits in it, never by any
 * further on. So days that come in at either end change no column already filled, which one plan over
 * all of them would (`planScrolling`).
 *
 * Works on heights alone, which `rendering/list-run.ts` reads from the page. DOM-free, and it changes
 * nothing it is given.
 */

import { type DayHeights, type DayPart, above, bodyHeight } from './list-columns';

/** A row by the place of its day among those known, and its own on the day. */
export interface Spot {
  readonly day: number;
  readonly row: number;
}

/** One column, and where the next one in the same direction goes on. */
export interface FilledColumn {
  readonly parts: readonly DayPart[];
  /** Forward the first row after it, backward its own first. */
  readonly next: Spot;
  /** Whether it is as full as it gets: more days after it take nothing out of it and add nothing. */
  readonly full: boolean;
}

/** The days known. */
export interface Flow {
  readonly count: number;
  /** How tall one is, asked of those alone that a column could hold. */
  heights(day: number): DayHeights;
  /** The one that starts a column whatever stands before it, or -1 for none. */
  readonly starts: number;
}

/**
 * Fills a column downward.
 *
 * A day that is not through at its foot goes on in the next column. No date is left there with a single
 * item under it where the rest goes on, and no last item goes on alone, as far as the day has others.
 *
 * @param flow - The days
 * @param from - The row it starts with
 * @param room - How tall it may be
 * @returns The column; not full where the days end in it, and empty where they end before it
 */
export function fillForward(
  { count: known, heights, starts }: Flow,
  from: Spot,
  room: number,
): FilledColumn {
  const parts: DayPart[] = [];
  let used = 0;
  let { day, row } = from;
  for (; day < known; day += 1, row = 0) {
    if (parts.length > 0 && day === starts) return { parts, next: { day, row: 0 }, full: true };
    const its = heights(day);
    const count = its.rows.length;
    const top = used + above(its, row, parts.length === 0);
    let to = row;
    while (to < count && top + bodyHeight(its, row, to + 1) <= room) to += 1;
    if (to === count) {
      parts.push({ day, from: row, to });
      used = top + bodyHeight(its, row, to);
      continue;
    }
    if (to === row) {
      if (parts.length > 0) return { parts, next: { day, row }, full: true };
      // Taller than the column: alone in it, cut.
      to = row + 1;
    } else if (count - to === 1 && to - row > 2) to -= 1;
    if (row === 0 && to === 1 && parts.length > 0) return { parts, next: { day, row }, full: true };
    parts.push({ day, from: row, to });
    return { parts, next: to < count ? { day, row: to } : { day: day + 1, row: 0 }, full: true };
  }
  return { parts, next: { day, row: 0 }, full: false };
}

/**
 * Fills a column upward, so that it ends right before a row.
 *
 * @param flow - The days
 * @param before - The row after it
 * @param room - How tall it may be
 * @returns The column; not full where the days begin in it, and empty where they begin after it
 */
export function fillBackward({ heights, starts }: Flow, before: Spot, room: number): FilledColumn {
  const parts: DayPart[] = [];
  // What the parts below the topmost take, each with what stands above it there.
  let below = 0;
  let day = before.row > 0 ? before.day : before.day - 1;
  let to = before.row;
  for (; day >= 0; day -= 1, to = 0) {
    const its = heights(day);
    to ||= its.rows.length;
    const end = to;
    const fits = (from: number) =>
      below + above(its, from, true) + bodyHeight(its, from, end) <= room;
    let from = end;
    while (from > 0 && fits(from - 1)) from -= 1;
    if (from > 0) {
      const under = { day: day + 1, row: 0 };
      if (from === to) {
        if (parts.length > 0) return { parts, next: under, full: true };
        from = to - 1;
      } else {
        if (from === 1 && to - from > 2) from += 1;
        const count = its.rows.length;
        const lone = from === 1 || (to === count && to - from === 1);
        if (lone && count > 1 && parts.length > 0) return { parts, next: under, full: true };
      }
      if (from > 0) {
        parts.unshift({ day, from, to });
        return { parts, next: { day, row: from }, full: true };
      }
    }
    parts.unshift({ day, from: 0, to });
    below += above(its, 0, false) + bodyHeight(its, 0, to);
    if (day === starts) return { parts, next: { day, row: 0 }, full: true };
  }
  return { parts, next: { day: 0, row: 0 }, full: false };
}
