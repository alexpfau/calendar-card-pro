/**
 * Where Grid's to-dos go (spec §4.4), once its events are laid out: date-only to-dos as pills in
 * the all-day band's free rows, timed ones as one-line markers at their due minute wherever the
 * drawn events leave room. Pure, and free of Lit and of the page, so it is tested on its own.
 *
 * Events are placed first and never move. A pill takes a band row no banner holds in its day's
 * column, and may open rows up to `allday_band_max_rows`, as one more all-day event would. A marker
 * is drawn only where its hit area, its box and a pixel above and below, meets no drawn event: the
 * rectangles are the ones the browser drew, read off the page, so clipping, clearance and minimum
 * heights are all in them. Markers whose hit areas meet collapse into one, which opens the day's
 * Day Panel. Whatever is not drawn is counted in the day's mark after its date: a to-do outside the
 * drawn hours or crossing their end, one over an event, one past the band's last row, and every
 * timed one until the plane has been measured.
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
}

/** Where one day's band items go. */
export interface GridBandColumn {
  /** The overdue entry's row, where today draws it in the band. */
  readonly entryRow?: number;
  readonly pills: ReadonlyArray<{ readonly todo: DayTodo; readonly row: number }>;
  /** Date-only to-dos no row was left for. */
  readonly left: number;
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
 * on the rows no banner holds in its column, from the top, up to `maxRows`.
 *
 * @param days - Each column's request, undefined for none
 * @param banners - The banners as the band placed them
 * @param maxRows - `allday_band_max_rows`
 * @returns The plan
 */
export function planGridBand(
  days: ReadonlyArray<GridBandDay | undefined>,
  banners: readonly BannerRow[],
  maxRows: number,
): GridBandPlan {
  let rows = 0;
  const columns = days.map((day, column): GridBandColumn | undefined => {
    if (!day) return undefined;
    const taken = new Set(
      banners
        .filter((banner) => column >= banner.column && column < banner.column + banner.span)
        .map((banner) => banner.row),
    );
    const free: number[] = [];
    for (let row = 1; row <= Math.floor(maxRows); row += 1) if (!taken.has(row)) free.push(row);
    let next = 0;
    const entryRow = day.entry && next < free.length ? free[next++] : undefined;
    const pills: Array<{ todo: DayTodo; row: number }> = [];
    for (const todo of day.todos) {
      if (next >= free.length) break;
      pills.push({ todo, row: free[next++] });
    }
    if (next > 0) rows = Math.max(rows, free[next - 1]);
    return {
      ...(entryRow !== undefined && { entryRow }),
      pills,
      left: day.todos.length - pills.length,
    };
  });
  return { rows, columns };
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
  /** The slot it may take across the day, its lane's or the whole column, in pixels. */
  readonly left: number;
  readonly right: number;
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
  /** Every drawn event's box: blocks, `+N` strips, a new event being drawn or moved. */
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
 * A marker's top as its style writes it: its minute's share of the plane, never nearer the plane's
 * top than its hit area's extra, where the band above is another's target. As `placeMarkers`
 * places it at any height, so a plan kept across a resize is drawn where it was checked.
 *
 * @param marker - The marker
 * @param startMin - The drawn hours' first minute
 * @param endMin - Their end
 * @returns The CSS value
 */
export function markerTopStyle(
  marker: Pick<PlacedMarker, 'minute'>,
  startMin: number,
  endMin: number,
): string {
  return `max(${HIT_EXTRA}px, ${((marker.minute - startMin) / (endMin - startMin)) * 100}%)`;
}

/**
 * Where a day's timed to-dos are drawn (spec §4.4). Until the plane is measured nothing is: every
 * one is counted. A to-do outside the drawn hours, or whose hit area crosses the plane's end, or
 * meets a drawn event, is counted. One whose hit area meets a marker already drawn joins it; else
 * it is a marker of its own.
 *
 * @param input - The plane, the events drawn on it and the to-dos
 * @returns The plan
 */
export function placeMarkers(input: MarkerInput): MarkerPlan {
  const span = input.endMin - input.startMin;
  if (!(input.height > 0) || !(input.width > 0) || !(span > 0)) {
    return { markers: [], hidden: input.todos.map((todo) => todo.id) };
  }
  const pitch = input.height / span;
  const height = input.markerHeight;
  const markers: Array<{
    minute: number;
    top: number;
    left: number;
    right: number;
    ids: string[];
  }> = [];
  const hidden: string[] = [];
  for (const todo of input.todos) {
    if (todo.minute < input.startMin || todo.minute >= input.endMin) {
      hidden.push(todo.id);
      continue;
    }
    // No higher than its hit area's extra above the plane's top, where the band above it is
    // another's target: so a marker at the first hour still takes the whole 24 px.
    const top = Math.max(HIT_EXTRA, (todo.minute - input.startMin) * pitch);
    const at = { top, left: todo.left, right: todo.right };
    const hit = hitBox(at, height);
    if (
      hit.bottom > input.height + HIT_EXTRA ||
      input.obstacles.some((box) => overlaps(box, hit))
    ) {
      hidden.push(todo.id);
      continue;
    }
    const joined = markers.find((marker) => overlaps(hitBox(marker, height), hit));
    if (joined) {
      joined.ids.push(todo.id);
      continue;
    }
    markers.push({ minute: todo.minute, ...at, ids: [todo.id] });
  }
  return { markers, hidden };
}
