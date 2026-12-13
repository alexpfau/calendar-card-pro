/**
 * What the sidebar shows (spec §6.4, §6.5): in Lists mode a block per list the calendar view
 * shows, each list's open to-dos in its own order; in Today mode three sections across those
 * lists, Overdue, Today and Coming Up through a week ahead. Pure: the surface decides how many
 * rows each block draws (`fill.ts`) and keeps them in place while a viewer works (`sidebar.ts`).
 */

import { type ListModel, type Model, NONE_KEPT, type RowModel, byDue, openRows } from './model';
import { daysFrom, dueDay } from './text';

/** The sidebar's two modes. */
export type SidebarMode = 'lists' | 'today';

/** Why a block draws one status row in place of its rows. */
export type BlockStatus =
  'loading' | 'allDone' | 'nothingToday' | 'unavailable' | 'needsVersion' | 'notSetUp' | 'failed';

/** One block: a list's in Lists mode, a section in Today mode. */
export interface SidebarBlock {
  /** `list:` and the list's id, or `overdue`, `today` or `coming`. */
  readonly key: string;
  /** The list, in Lists mode. */
  readonly list?: ListModel;
  /** Its item rows, in order. */
  readonly rows: readonly RowModel[];
  /** What its header counts: the list's open to-dos, or the section's. */
  readonly count: number;
  /** Its status row, where it draws one. */
  readonly status?: BlockStatus;
  /** Lists that could not load, shown alongside Today's rows. */
  readonly failures?: readonly ListModel[];
  /** Coming Up's heading reads Tomorrow: every to-do in it is due tomorrow (R2-12). */
  readonly tomorrow?: boolean;
}

/**
 * The lists the calendar view shows, the filter's hidden ones left out (spec §9.6), in
 * configuration order.
 *
 * @param model - The model
 * @param hidden - The lists the filter hides
 * @returns The lists
 */
export function shownLists(model: Model, hidden: ReadonlySet<string>): ListModel[] {
  return model.lists.filter((list) => !hidden.has(list.id));
}

/**
 * Whether the mode control offers Today (spec §6.5): some configured list is still loading, or is
 * available and keeps dates or holds a dated item, as the To-dos view offers it (`offersDates`):
 * an unavailable list counts nowhere (§15.2). Judged over every configured list, so the filter
 * never takes the segment away.
 *
 * @param model - The model
 * @returns Whether it does
 */
export function offersToday(model: Model): boolean {
  return model.lists.some(
    (list) =>
      list.status === 'loading' ||
      (list.available &&
        (list.keeps.date || list.rows.some((row) => row.item.due.kind !== 'none'))),
  );
}

/**
 * The Today segment's number (spec §3.6): open to-dos overdue or due today in the shown lists.
 *
 * @param lists - The shown lists
 * @returns The number
 */
export function todayCount(lists: readonly ListModel[]): number {
  return lists
    .filter((list) => list.available)
    .reduce(
      (sum, list) =>
        sum + list.rows.filter((row) => !row.done && (row.due.overdue || row.due.dueToday)).length,
      0,
    );
}

/**
 * Lists mode's blocks (spec §6.4, §6.8): each list's open to-dos, overdue first, then by due, then
 * undated in the list's own order; a status row where it holds none to draw. An unavailable list
 * keeps the rows of its last snapshot.
 *
 * @param lists - The shown lists
 * @returns The blocks
 */
export function listBlocks(lists: readonly ListModel[]): SidebarBlock[] {
  return lists.map((list) => {
    const key = `list:${list.id}`;
    const count = list.openCount;
    switch (list.status) {
      case 'loading':
      case 'needsVersion':
      case 'notSetUp':
      case 'failed':
        return { key, list, rows: [], count, status: list.status };
      case 'notFound':
        return { key, list, rows: [], count, status: 'unavailable' };
      default: {
        const rows = openRows(list, NONE_KEPT);
        if (rows.length) return { key, list, rows, count };
        return { key, list, rows, count, status: list.available ? 'allDone' : 'unavailable' };
      }
    }
  });
}

/**
 * Today mode's sections (spec §6.5), over the shown lists Home Assistant reports available:
 * Overdue, from earlier days, oldest first, left out when empty; Today, everything due today, a
 * time already passed first, kept when empty; Coming Up, from tomorrow through today + 7, left
 * out when empty, reading Tomorrow when every to-do in it is due tomorrow. While a list is still
 * loading, one loading row. A time passed today is under Today, as the To-dos view's Today keeps it
 * in its period: "Overdue" means an earlier day on both (backlog item 559).
 *
 * @param lists - The shown lists
 * @param now - The moment
 * @returns The blocks
 */
export function todayBlocks(lists: readonly ListModel[], now: number): SidebarBlock[] {
  const counted = lists.filter((list) => list.available);
  const failures = lists.filter((list) => list.status === 'failed');
  if (counted.some((list) => list.status === 'loading')) {
    return [{ key: 'today', rows: [], count: 0, status: 'loading', failures }];
  }
  const open = counted
    .flatMap((list) => list.rows)
    .filter((row) => !row.done)
    .sort(byDue);
  const overdue = open.filter((row) => row.due.overdue);
  const today = open.filter((row) => row.due.dueToday);
  const coming = open.filter((row) => row.due.dueSoon);
  const blocks: SidebarBlock[] = [];
  if (overdue.length) blocks.push({ key: 'overdue', rows: overdue, count: overdue.length });
  blocks.push(
    today.length || failures.length
      ? { key: 'today', rows: today, count: today.length, failures }
      : { key: 'today', rows: [], count: 0, status: 'nothingToday' },
  );
  if (coming.length) {
    blocks.push({
      key: 'coming',
      rows: coming,
      count: coming.length,
      tomorrow: coming.every((row) => daysFrom(dueDay(row.item.due)!, now) === 1),
    });
  }
  return blocks;
}
