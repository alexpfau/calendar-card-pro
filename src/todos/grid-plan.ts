/**
 * Where Grid's to-dos go (spec §4.4), once its events are laid out: date-only to-dos as pills in
 * the all-day band's free rows, timed ones as one-line markers at their due minute wherever the
 * drawn events leave room. Pure, and free of Lit and of the page, so it is tested on its own.
 *
 * Events are placed first and never move. A pill takes a band row no banner holds in its day's
 * column, and may open rows up to `allday_band_max_rows`, as one more all-day event would. A marker
 * is drawn only where its hit area, its box and a pixel above and below, meets no drawn event: the
 * rectangles are the ones the browser drew, read off the page, so clipping, clearance and minimum
 * heights are all in them. So is the marker's own place: the card positions it as an event block
 * starting at its minute (`grid.ts` › `placeAtMinute`), and the browser's box for it, read off an
 * unseen probe drawn there, is the one checked. Markers whose hit areas meet collapse into one, which opens the day's
 * Day Panel. Whatever is not drawn is counted in the day's "+N more" in the band, with the all-day
 * events the band has no row for: a to-do outside the drawn hours or crossing their end, one over an
 * event, and one past the band's last row. A timed one is counted only
 * once the plane has been measured; until then it is not known to be hidden.
 */

import type { DayTodo } from './project';

/** A pixel above and below every marker, so its target is at least 24 px tall (spec §4.4). */
export const HIT_EXTRA = 1;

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
  /** Its timed to-dos the plane does not draw, which its "+N more" counts. */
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

//-----------------------------------------------------------------------------
// MARKERS
//-----------------------------------------------------------------------------

/** A box in a day's plane, in CSS pixels from its top and inline start. */
export interface Box {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** One timed to-do to place. */
export interface MarkerTodo {
  readonly id: string;
  /** Its due's minute of the day. */
  readonly minute: number;
  /**
   * Where the browser draws its marker's box, in pixels from the plane's top and inline start: an
   * event block's top edge at its minute, and its lane's or the whole column's inline edges.
   */
  readonly top: number;
  readonly left: number;
  readonly right: number;
  /**
   * Its marker's height as its probe draws it, which a list's scale sets (backlog item 680); the
   * day's {@link MarkerInput.markerHeight} where it is not measured.
   */
  readonly height?: number;
  /** Whether it runs across every lane, its list having none. */
  readonly across?: boolean;
}

/** What placing a day's markers reads. */
export interface MarkerInput {
  /** The plane's height and width as drawn, 0 until it is measured. */
  readonly height: number;
  readonly width: number;
  /** The drawn hours, as minutes of the day. */
  readonly startMin: number;
  readonly endMin: number;
  /** A marker's height, without its hit area. */
  readonly markerHeight: number;
  /** Every drawn event's box: blocks and `+N` strips, but no event being drawn or moved. */
  readonly obstacles: readonly Box[];
  /** The day's timed to-dos, in time order. */
  readonly todos: readonly MarkerTodo[];
}

/** A drawn marker: the first of its to-dos' place and slot, and every to-do it stands for. */
export interface PlacedMarker {
  readonly minute: number;
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly ids: readonly string[];
}

/** A day's markers, and the to-dos its mark counts instead. */
export interface MarkerPlan {
  readonly markers: readonly PlacedMarker[];
  readonly hidden: readonly string[];
}

/** Whether two boxes share any area. */
export function overlaps(a: Box, b: Box): boolean {
  return a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;
}

/**
 * A marker's hit area at a top: its box and {@link HIT_EXTRA} above and below.
 *
 * @param marker - Its top and slot
 * @param height - Its height
 * @returns The box
 */
export function hitBox(marker: Pick<PlacedMarker, 'top' | 'left' | 'right'>, height: number): Box {
  return {
    top: marker.top - HIT_EXTRA,
    bottom: marker.top + height + HIT_EXTRA,
    left: marker.left,
    right: marker.right,
  };
}

/**
 * Whether two plans of a day draw the same: the same markers at the same minutes, and the same
 * to-dos counted. A measurement that finds the same keeps what is drawn.
 *
 * @param a - One plan
 * @param b - The other
 * @returns Whether they draw the same
 */
export function samePlan(a: MarkerPlan, b: MarkerPlan): boolean {
  return (
    a.hidden.join() === b.hidden.join() &&
    a.markers.length === b.markers.length &&
    a.markers.every(
      (marker, index) =>
        marker.ids.join() === b.markers[index].ids.join() &&
        marker.minute === b.markers[index].minute,
    )
  );
}

/**
 * Where a day's timed to-dos are drawn (spec §4.4). Until the plane is measured nothing is: every
 * one is counted. A to-do outside the drawn hours, or whose hit area leaves the plane at either
 * end, or meets a drawn event, is counted. One whose hit area meets a marker already drawn joins
 * it; else it is a marker of its own.
 *
 * @param input - The plane, the events drawn on it and the to-dos
 * @returns The plan
 */
export function placeMarkers(input: MarkerInput): MarkerPlan {
  const span = input.endMin - input.startMin;
  if (!(input.height > 0) || !(input.width > 0) || !(span > 0)) {
    return { markers: [], hidden: input.todos.map((todo) => todo.id) };
  }
  // Those of a lane first: one across them all joins none of theirs, whose lane it isn't in, so it has
  // no room beside them, in whatever order the lists stand.
  const todos = [
    ...input.todos.filter(({ across }) => !across),
    ...input.todos.filter(({ across }) => across),
  ];
  const markers: Array<{
    across: boolean;
    minute: number;
    top: number;
    left: number;
    right: number;
    ids: string[];
    height: number;
  }> = [];
  const hidden: string[] = [];
  for (const todo of todos) {
    if (
      todo.minute < input.startMin ||
      todo.minute >= input.endMin ||
      !Number.isFinite(todo.top) ||
      !(todo.right > todo.left)
    ) {
      hidden.push(todo.id);
      continue;
    }
    const at = { top: todo.top, left: todo.left, right: todo.right };
    // Each marker at its own height: one set larger at its list's scale is taller than the rest.
    const height = todo.height !== undefined && todo.height > 0 ? todo.height : input.markerHeight;
    const hit = hitBox(at, height);
    // Never into the band above, which is another's target, nor past the plane's end. A block's
    // clearance keeps a marker at the first hour a pixel down, so its whole 24 px is the plane's.
    if (
      hit.top < 0 ||
      hit.bottom > input.height + HIT_EXTRA ||
      input.obstacles.some((box) => overlaps(box, hit))
    ) {
      hidden.push(todo.id);
      continue;
    }
    const joined = markers.find((marker) => overlaps(hitBox(marker, marker.height), hit));
    if (joined && todo.across && !joined.across) {
      hidden.push(todo.id);
      continue;
    }
    if (joined) {
      joined.ids.push(todo.id);
      continue;
    }
    markers.push({
      across: todo.across === true,
      minute: todo.minute,
      ...at,
      ids: [todo.id],
      height,
    });
  }
  return {
    markers: markers
      .map(({ height: _height, across: _across, ...marker }) => marker)
      .sort((a, b) => a.minute - b.minute),
    hidden,
  };
}
