/**
 * What the sidebar shows (spec §6.4, §6.5): in Lists mode a block per list the calendar view
 * shows, each list's open to-dos in its own order; in Today mode three sections across those
 * lists, Overdue, Today and Coming Up through a week ahead. Pure: the surface decides how many
 * rows each block draws (`fill.ts`) and keeps them in place while a viewer works (`sidebar.ts`).
 */

import { type ListModel, type Model, NONE_KEPT, type RowModel, byDue, openRows } from './model';
import type { GroupProfile } from './profile-groups';
import { daysFrom, dueDay } from './text';

/** The sidebar's two modes. */
export type SidebarMode = 'lists' | 'today';

/** Why a block draws one status row in place of its rows. */
export type BlockStatus =
  'loading' | 'allDone' | 'nothingToday' | 'unavailable' | 'needsVersion' | 'notSetUp' | 'failed';

/** One block: a list's or a profile's in Lists mode, a section in Today mode. */
export interface SidebarBlock {
  /** `list:` and the list's id, `profile:` and the profile's, or `overdue`, `today` or `coming`. */
  readonly key: string;
  /** The list, in Lists mode, for a list's own block. */
  readonly list?: ListModel;
  /** The profile, for a profile's block: its lists' rows in one queue (backlog item 821). */
  readonly profile?: GroupProfile;
  /** A profile's block's lists, in order. */
  readonly lists?: readonly ListModel[];
  /** Whether its count leaves out a list still loading or one that failed: "12+". */
  readonly partial?: boolean;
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

/** A list's open rows as a block draws them, overdue first, then by due, then undated. */
export type RowsOf = (list: ListModel, rows: RowModel[]) => RowModel[];

/** The rows as each list holds them. */
const ownRows: RowsOf = (_list, rows) => rows;

/**
 * A profile's lists' open rows in one queue (backlog item 821): dated rows by due, overdue first
 * and oldest first, a date before a time; then the undated rows in runs by list, each in its list's
 * own order, so a run can still be reordered.
 *
 * @param lists - The lists, in order
 * @param rowsOf - Each list's open rows, in the order it draws them
 * @returns The rows
 */
export function mergedRows(lists: readonly ListModel[], rowsOf: RowsOf = ownRows): RowModel[] {
  const each = lists.map((list) => rowsOf(list, openRows(list, NONE_KEPT)));
  const at = new Map(lists.map((list, index) => [list.id, index]));
  const dated = each
    .flat()
    .filter((row) => row.item.due.kind !== 'none')
    .sort((a, b) => byDue(a, b) || at.get(a.listId)! - at.get(b.listId)!);
  return [...dated, ...each.flatMap((rows) => rows.filter((row) => row.item.due.kind === 'none'))];
}

/**
 * The rows a profile's block draws when it has room for `size` (backlog item 821): every list's
 * first rows up to its floor, so none of its lists drops out of view, then the queue's first rows
 * beyond them, drawn in the queue's order.
 *
 * @param rows - The block's rows, in its queue's order
 * @param floor - The rows each list keeps at the least, where it holds them
 * @param size - How many it draws
 * @returns The rows drawn
 */
export function pickRows(rows: readonly RowModel[], floor: number, size: number): RowModel[] {
  if (size >= rows.length) return [...rows];
  const taken = new Set<RowModel>();
  const kept = new Map<string, number>();
  for (const row of rows) {
    if (taken.size >= size) break;
    const count = kept.get(row.listId) ?? 0;
    if (count >= floor) continue;
    kept.set(row.listId, count + 1);
    taken.add(row);
  }
  for (const row of rows) {
    if (taken.size >= size) break;
    taken.add(row);
  }
  return rows.filter((row) => taken.has(row));
}

/**
 * The floor of a block in Lists mode: `sidebar_min_rows` of each of its lists' rows, where it holds
 * them; a profile's block keeps that for every one of its lists.
 *
 * @param block - The block
 * @param minimum - `todos.sidebar_min_rows`
 * @returns The floor
 */
export function floorOf(block: SidebarBlock, minimum: number): number {
  if (!block.lists) return Math.min(minimum, block.rows.length);
  const held = new Map<string, number>();
  for (const row of block.rows) held.set(row.listId, (held.get(row.listId) ?? 0) + 1);
  return [...held.values()].reduce((sum, count) => sum + Math.min(minimum, count), 0);
}

/** A profile's lists counted together. */
export interface ProfileTotals {
  /** Open to-dos, across the lists read. */
  readonly count: number;
  /** Overdue to-dos, across the lists read. */
  readonly overdue: number;
  /** Whether a list still loading or one that failed is left out: "12+". */
  readonly partial: boolean;
}

/**
 * A profile's lists counted together (backlog item 821), as its sidebar header, its rail row, its
 * overview's title and its peek all count them: the lists read, a list still loading, waiting for
 * a newer Home Assistant or one that failed left out and the count said to be open, "12+".
 *
 * @param lists - Its lists
 * @returns The totals
 */
export function profileTotals(lists: readonly ListModel[]): ProfileTotals {
  const read = lists.filter((list) => !UNREAD.has(list.status));
  return {
    count: read.reduce((sum, list) => sum + (list.available ? list.openCount : 0), 0),
    overdue: read.reduce((sum, list) => sum + (list.available ? list.overdueCount : 0), 0),
    partial: read.length < lists.length,
  };
}

/**
 * A profile's block (backlog item 821): its lists' open rows in one queue, counted together; a
 * list that failed says so on a line of its own, and a list loading or failed leaves the count
 * open, "12+". A status row where it draws no row: loading while a list loads, Unavailable where
 * every list is, else All done.
 *
 * @param profile - The profile
 * @param lists - Its shown lists
 * @param rowsOf - Each list's open rows, in the order it draws them
 * @returns The block
 */
function profileBlock(
  profile: GroupProfile,
  lists: readonly ListModel[],
  rowsOf: RowsOf,
): SidebarBlock {
  const key = `profile:${profile.id}`;
  const ready = lists.filter((list) => !UNREAD.has(list.status));
  const rows = mergedRows(
    ready.filter((list) => list.status !== 'notFound'),
    rowsOf,
  );
  const { count, partial } = profileTotals(lists);
  // A list that cannot be read, or that Home Assistant reports unavailable, says why on a line of
  // its own, as a failed one does, since the block's header names no list; where every list says
  // the same, the block says it once, as a list's block does.
  const said = lists.filter((list) => listStatus(list) && list.status !== 'failed');
  const alike =
    rows.length === 0 && said.length === lists.length && new Set(said.map(listStatus)).size === 1;
  if (alike) return { key, profile, lists, rows, count, partial, status: listStatus(said[0]) };
  const failures = lists.filter((list) => listStatus(list) !== undefined);
  const base = { key, profile, lists, rows, count, partial, failures };
  if (rows.length) return base;
  if (lists.some((list) => list.status === 'loading')) return { ...base, status: 'loading' };
  if (failures.length === lists.length) return base;
  return { ...base, status: 'allDone' };
}

/**
 * What a list of a profile's block says on a line of its own (backlog item 821): that it failed,
 * needs a newer Home Assistant or is not set up, or that it is unavailable, gone from Home
 * Assistant or kept from its last snapshot. Undefined for a list read, or loading.
 *
 * @param list - The list
 * @returns Its line's status
 */
export function listStatus(list: ListModel): BlockStatus | undefined {
  switch (list.status) {
    case 'failed':
    case 'needsVersion':
    case 'notSetUp':
      return list.status;
    case 'notFound':
      return 'unavailable';
    case 'loading':
      return undefined;
    default:
      return list.available ? undefined : 'unavailable';
  }
}

/** The states in which a list holds no rows to draw yet. */
const UNREAD: ReadonlySet<string> = new Set(['loading', 'needsVersion', 'notSetUp', 'failed']);

/**
 * Lists mode's blocks (spec §6.4, §6.8): each list's open to-dos, overdue first, then by due, then
 * undated in the list's own order; a status row where it holds none to draw. An unavailable list
 * keeps the rows of its last snapshot. A profile whose lists group (`profile-groups.ts`) draws one
 * block for them where its first shown list is, its rows in one queue (backlog item 821).
 *
 * @param lists - The shown lists
 * @param groupOf - The profile a list's block is grouped under, where it is
 * @param rowsOf - Each list's open rows, in the order it draws them
 * @returns The blocks
 */
export function listBlocks(
  lists: readonly ListModel[],
  groupOf?: (listId: string) => GroupProfile | undefined,
  rowsOf: RowsOf = ownRows,
): SidebarBlock[] {
  const drawn = new Set<string>();
  return lists.flatMap((list): SidebarBlock | SidebarBlock[] => {
    const profile = groupOf?.(list.id);
    if (profile) {
      if (drawn.has(profile.id)) return [];
      drawn.add(profile.id);
      const members = lists.filter((each) => groupOf!(each.id)?.id === profile.id);
      return [profileBlock(profile, members, rowsOf)];
    }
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
        const rows = rowsOf(list, openRows(list, NONE_KEPT));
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
