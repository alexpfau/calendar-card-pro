/**
 * Which rows of the all-day band Grid's to-dos take (spec §4.4): date-only ones as pills in the rows
 * its banners leave free, and the day's "+N more". Pure, and free of Lit and of the page, so it is
 * tested on its own.
 *
 * Events are placed first and never move. A pill takes a band row no banner holds in its day's
 * column, and may open rows up to `allday_band_max_rows`, as one more all-day event would. Whatever
 * is not drawn is counted in the day's "+N more", with the all-day events the band has no row for: a
 * date-only to-do past the band's last row, and a timed one outside the set hours. A timed one
 * inside them is the card's to lay out among the day's events (`grid.ts` › `layoutDayBlocks`). Only
 * one without a lane, where the lanes leave it no room, comes to the band all the same.
 */

import type { DayTodo } from './project';

/** The smallest marker, in CSS pixels; it grows with its text to `1.6em`. */
export const MARKER_MIN_HEIGHT = 22;

/** A marker's height at a font size: `max(22px, 1.6em)`. */
export function markerHeight(fontPx: number): number {
  return Math.max(MARKER_MIN_HEIGHT, 1.6 * (Number.isFinite(fontPx) && fontPx > 0 ? fontPx : 16));
}

//-----------------------------------------------------------------------------
// THE BAND
//-----------------------------------------------------------------------------

/** A banner as the band placed it: its first column, how many it spans, its row from 1. */
export interface BannerRow {
  readonly column: number;
  readonly span: number;
  readonly row: number;
}

/** What one day asks of the band. */
export interface GridBandDay {
  /** Its date-only to-dos, in order. */
  readonly todos: readonly DayTodo[];
  /** Whether today's overdue entry asks for a row. */
  readonly entry: boolean;
  /** Its timed to-dos outside the drawn hours, which its "+N more" counts. */
  readonly extra: number;
}

/** Where one day's band items go. */
export interface GridBandColumn {
  /** The overdue entry's row, where today draws it in the band. */
  readonly entryRow?: number;
  readonly pills: ReadonlyArray<{ readonly todo: DayTodo; readonly row: number }>;
  /** Date-only to-dos no row was left for. */
  readonly left: number;
  /**
   * The day's "+N more", where it counts any to-do: what of its to-dos it counts, the date-only
   * ones no row was left for and its `extra`, and its row.
   */
  readonly more?: { readonly todos: number; readonly row: number };
  /**
   * Whether the day asks the card to keep its band's last row for its "+N more": a banner holds
   * that row, and no pill of its own can give it up.
   */
  readonly reserve: boolean;
}

/** The band's to-dos. */
export interface GridBandPlan {
  /** The rows they need, the highest one used; 0 for none. */
  readonly rows: number;
  /** By column; undefined where a day asks nothing. */
  readonly columns: ReadonlyArray<GridBandColumn | undefined>;
}

/**
 * The band rows a day's to-dos take (spec §4.4): each day's entry first, then its pills in order,
 * on the rows no banner holds in its column, from the top, up to `maxRows`; and the day's "+N more",
 * where anything of the day is not drawn, on the lowest row left, as Month's takes its last line, or
 * under every banner of the day where it counts events that are over (`folded`).
 *
 * A day whose band keeps its last row for "+N more" (`reserved`), as the card keeps it for the
 * all-day events it has no row for, draws its to-dos above that row. A day with no row left for
 * "+N more" gives it the row of its last pill; with none, it asks the card for its last row.
 *
 * @param days - Each column's request, undefined for none
 * @param banners - The banners as the band placed them, every one drawn
 * @param maxRows - `allday_band_max_rows`
 * @param reserved - By column, whether the band keeps its last row for the day's "+N more"
 * @param folded - By column, whether that counts events though no row is kept for it
 * @returns The plan
 */
export function planGridBand(
  days: ReadonlyArray<GridBandDay | undefined>,
  banners: readonly BannerRow[],
  maxRows: number,
  reserved: readonly boolean[] = [],
  folded: readonly boolean[] = [],
): GridBandPlan {
  const last = Math.max(1, Math.floor(maxRows));
  let rows = 0;
  const columns = days.map((day, column): GridBandColumn | undefined => {
    if (!day) return undefined;
    const kept = reserved[column] === true;
    const counts = kept || folded[column] === true;
    const taken = new Set(
      banners
        .filter((banner) => column >= banner.column && column < banner.column + banner.span)
        .map((banner) => banner.row),
    );
    const free: number[] = [];
    for (let row = 1; row <= (kept ? last - 1 : last); row += 1) {
      if (!taken.has(row)) free.push(row);
    }
    let next = 0;
    // One row for the entry and one pill would leave none for "+N more", and ask the card to keep
    // one, where the entry would then go to the date anyway: it goes there now, and the pill takes
    // the row, as Month's does.
    const entryFalls = !counts && day.extra === 0 && free.length === 1 && day.todos.length === 1;
    const entryRow = day.entry && !entryFalls && next < free.length ? free[next++] : undefined;
    const pills: Array<{ todo: DayTodo; row: number }> = [];
    for (const todo of day.todos) {
      if (next >= free.length) break;
      pills.push({ todo, row: free[next++] });
    }
    let left = day.todos.length - pills.length;
    let more: { todos: number; row: number } | undefined;
    let reserve = false;
    if (counts || left > 0 || day.extra > 0) {
      // What is over counts under everything the day draws, wherever a row above it is free.
      const open = free.slice(next);
      const under = open.find((at) => at > Math.max(0, ...taken)) ?? open[open.length - 1];
      let row: number | undefined = kept ? last : folded[column] ? under : open[0];
      if (row === undefined && pills.length > 0) {
        row = pills.pop()!.row;
        left += 1;
      }
      if (row === undefined) reserve = true;
      else more = { todos: left + day.extra, row };
    }
    rows = Math.max(rows, entryRow ?? 0, ...pills.map((pill) => pill.row), more?.row ?? 0);
    return {
      ...(entryRow !== undefined && { entryRow }),
      pills,
      left,
      ...(more && { more }),
      reserve,
    };
  });
  return { rows, columns };
}

/** The rows one day's to-dos take across every lane of its band, whose lists have none. */
export interface AcrossPlan {
  readonly pills: ReadonlyArray<{ readonly todo: DayTodo; readonly row: number }>;
  /** Those no row is free for in every lane. */
  readonly left: number;
}

/**
 * Places them, before the lanes' own: each on the lowest row no banner holds in any lane.
 *
 * @param todos - The to-dos, in the day's order
 * @param banners - The banners as the band placed them
 * @param maxRows - `allday_band_max_rows`
 * @param kept - Whether a lane keeps its last row for its "+N more"
 * @returns The plan
 */
export function planAcross(
  todos: readonly DayTodo[],
  banners: readonly BannerRow[],
  maxRows: number,
  kept: boolean,
): AcrossPlan {
  const last = Math.max(1, Math.floor(maxRows)) - (kept ? 1 : 0);
  const taken = new Set(banners.map(({ row }) => row));
  const free = Array.from({ length: last }, (_, at) => at + 1).filter((row) => !taken.has(row));
  const pills = todos.slice(0, free.length).map((todo, at) => ({ todo, row: free[at] }));
  return { pills, left: todos.length - pills.length };
}
