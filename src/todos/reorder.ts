/**
 * Drag and drop for to-dos (backlog item 460), with no DOM: which rows a drag may reorder, where a
 * drop lands in a list's own order, the order shown while a reorder is on its way, and whether a
 * drop onto another list can move a to-do there at once.
 *
 * A list keeps spec §7.4's order: dated items by due, then undated ones in the list's own order.
 * `todo/item/move` changes only that own order, so a reorder moves an undated open row among the
 * undated open rows by default, or any open row on a list page showing Custom order.
 */

import type { ListModel, RowModel } from './model';
import { type MovePayload, freezePayload } from './move';
import { FEATURE, sameDue } from './writes';

/**
 * Whether a list can be reordered from this card at all: it reports bit 8, can be written, the
 * lock allows an edit, and every item has a uid of its own, which a place is named by.
 *
 * @param list - The list
 * @param lock - The card's effective lock
 * @returns Whether it can
 */
export function reorders(list: ListModel, lock: { readonly allow_edit: boolean }): boolean {
  return (
    list.writable &&
    (list.mask & FEATURE.move) === FEATURE.move &&
    lock.allow_edit &&
    list.rows.every((row) => row.item.identity)
  );
}

/**
 * Whether a row's own place in its list can move: undated, open and not on its way to completed,
 * with a uid no title in its list repeats, in a list that {@link reorders}.
 *
 * @param list - Its list
 * @param row - The row
 * @param lock - The card's effective lock
 * @param includeDated - Whether the run follows provider order across all open rows
 * @returns Whether it can
 */
export function canReorder(
  list: ListModel,
  row: RowModel,
  lock: { readonly allow_edit: boolean },
  includeDated = false,
): boolean {
  const uid = row.item.uid;
  return (
    reorders(list, lock) &&
    !!uid &&
    !row.done &&
    row.item.state !== 'completed' &&
    (includeDated || row.item.due.kind === 'none') &&
    !list.rows.some((each) => each.item.summary === uid)
  );
}

/**
 * The uid a moved item follows once dropped among a run of rows: right after the last of the
 * others where it lands last, else right before the row it lands above, which in the list's own
 * order means right after whatever item precedes that row there, completed and dated ones
 * included, or first where nothing does.
 *
 * @param order - Every item's uid, in the list's own order
 * @param moved - The item dropped
 * @param run - The uids of the rows it was dropped among, in the order drawn, itself included
 * @param at - Where it landed among the others, counting from zero
 * @returns The uid it follows, null for first, or undefined where it lands where it already is
 */
export function previousFor(
  order: readonly string[],
  moved: string,
  run: readonly string[],
  at: number,
): string | null | undefined {
  const others = run.filter((uid) => uid !== moved);
  // Back between the same rows it was drawn between: nothing to send, though in the list's own
  // order the items around it may be ones the run never draws.
  if (!others.length || !order.includes(moved) || run.indexOf(moved) === at) return undefined;
  const rest = order.filter((uid) => uid !== moved);
  let previous: string | null;
  if (at < others.length) {
    const next = rest.indexOf(others[Math.max(0, at)]);
    if (next < 0) return undefined;
    previous = next > 0 ? rest[next - 1] : null;
  } else {
    previous = others[others.length - 1];
  }
  const now = order.indexOf(moved);
  return (now > 0 ? order[now - 1] : null) === previous ? undefined : previous;
}

/** A reorder sent and not yet settled: the item, and the uid it follows, or null for first. */
export interface PendingMove {
  readonly uid: string;
  readonly previous: string | null;
}

/**
 * A list's own order once moves are applied, each as `todo/item/move` applies it: the item taken
 * out and put right after the one it names, or first. A move naming an item no longer there
 * changes nothing.
 *
 * @param order - Every item's uid, in the list's own order
 * @param moves - The moves, in the order sent
 * @returns The order
 */
export function applyMoves(
  order: readonly string[],
  moves: readonly PendingMove[],
): readonly string[] {
  let now = [...order];
  for (const move of moves) {
    if (!now.includes(move.uid) || (move.previous !== null && !now.includes(move.previous))) {
      continue;
    }
    now = now.filter((uid) => uid !== move.uid);
    now.splice(move.previous === null ? 0 : now.indexOf(move.previous) + 1, 0, move.uid);
  }
  return now;
}

/**
 * A list's open rows as drawn, their undated ones in an order given, which shows a reorder on its
 * way before a snapshot does. The dated ones lead as they did, so only the undated run moves.
 *
 * @param rows - The open rows, as `openRows` orders them
 * @param order - The list's own order
 * @param includeDated - Whether to apply it across all open rows
 * @returns The rows
 */
export function inOrder(
  rows: readonly RowModel[],
  order: readonly string[],
  includeDated = false,
): RowModel[] {
  const place = new Map(order.map((uid, index) => [uid, index]));
  const at = (row: RowModel) => place.get(row.item.uid ?? '') ?? Infinity;
  if (includeDated) return [...rows].sort((a, b) => at(a) - at(b));
  const dated = rows.filter((row) => row.item.due.kind !== 'none');
  const undated = rows.filter((row) => row.item.due.kind === 'none');
  return [...dated, ...undated.sort((a, b) => at(a) - at(b))];
}

/**
 * Whether a drop can move a to-do to a list at once: the list keeps everything the to-do holds,
 * so the copy carries its due and notes as they are (spec §12.2 shows nothing). Otherwise the drop
 * opens its details with that list chosen, where those lines show and Save confirms.
 *
 * @param row - The row dropped
 * @param target - The list it was dropped on
 * @returns The payload if nothing would be lost, otherwise null
 */
export function losslessPayload(row: RowModel, target: ListModel): MovePayload | null {
  const { summary, due, description } = row.item;
  const payload = freezePayload({ summary, due, description }, target.mask);
  return payload &&
    (payload.exactDue || sameDue(payload.due, due)) &&
    payload.description === (description || null)
    ? payload
    : null;
}

/** A row held by the keyboard: its key, where it was picked up and where it is now in its run. */
export interface Grab {
  readonly listId: string;
  /** The drawn group it was picked up in. */
  readonly group: string;
  readonly key: string;
  readonly uid: string;
  /** The run's uids as drawn when it was picked up, itself included. */
  readonly run: readonly string[];
  readonly from: number;
  readonly at: number;
}

/**
 * Moves a held row by some places within its run, never past either end.
 *
 * @param grab - The grab
 * @param to - Where to: a step up (-1) or down (1), or the first or last place
 * @returns The grab moved, or the same grab at an end
 */
export function moveGrab(grab: Grab, to: -1 | 1 | 'first' | 'last'): Grab {
  const last = grab.run.length - 1;
  const at = to === 'first' ? 0 : to === 'last' ? last : Math.min(last, Math.max(0, grab.at + to));
  return at === grab.at ? grab : { ...grab, at };
}

/**
 * The run in the order a grab shows it: every other row in its place, the held one at its new
 * place.
 *
 * @param grab - The grab
 * @returns The uids
 */
export function grabOrder(grab: Grab): readonly string[] {
  const rest = grab.run.filter((uid) => uid !== grab.uid);
  rest.splice(grab.at, 0, grab.uid);
  return rest;
}

/** How near an edge of the pane the pointer has to be for a drag to scroll it, in px. */
export const EDGE = 40;

/** The most a drag scrolls the pane in one frame, in px. */
const MAX_STEP = 16;

/**
 * How far a drag scrolls the pane in a frame: nothing until the pointer comes within {@link EDGE}
 * of its top or bottom, then faster the nearer it comes, and fastest past the edge.
 *
 * @param y - The pointer's height on the page
 * @param top - The pane's top
 * @param bottom - Its bottom
 * @returns Pixels to scroll by: negative up, positive down
 */
export function edgeSpeed(y: number, top: number, bottom: number): number {
  const past = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
  return Math.max(-MAX_STEP, Math.min(MAX_STEP, Math.round((past * MAX_STEP) / EDGE)));
}

/**
 * Where a row dragged over a run lands: before the first other row whose middle lies below the
 * pointer, or last.
 *
 * @param middles - The other rows' vertical middles, in the order drawn
 * @param y - The pointer's height, on the same scale
 * @returns Its place among the others, counting from zero
 */
export function landing(middles: readonly number[], y: number): number {
  let at = 0;
  while (at < middles.length && y > middles[at]) at++;
  return at;
}
