/**
 * How many rows each tile of the To-dos view's All board draws, and in how many columns (backlog
 * item 545). The floor is `todos.all_min_rows`, five unless set (#1352): a tile draws every row of
 * a list that holds at most one more, else the floor and "+N more". Above it a tile draws as many rows as the height its grid row gets holds,
 * each row at its own height, keeping room for "+N more" when it is cut, and for the add row a list
 * that can add draws after its rows (backlog item 848).
 *
 * One grid row gets the whole room. Several share it max-min fairly, as the sidebar shares its room
 * among lists (`fill.ts`): a grid row that needs less than an even share takes only what it needs,
 * and the rest goes to the grid rows that hold more. That is only where every grid row keeps its
 * floor; where the floors alone do not fit, every tile draws its floor and the pane scrolls, as it
 * always has. A card whose height is its content has no room to fill, and draws the floor.
 *
 * On a card of fixed height every list takes one grid row wherever each tile stays at least
 * {@link ONE_ROW_MIN} wide; otherwise as many {@link TILE_MIN} columns as fit, never more than there
 * are lists, so no column stands empty.
 *
 * Pure: the view measures the pane and hidden probes and hands their heights here, never the rows
 * being planned.
 */

/**
 * The rows a tile draws at least unless `todos.all_min_rows` says otherwise, and unless the list
 * holds one more and no "+N more" is needed.
 */
export const BOARD_FLOOR = 5;
/** The narrowest a tile gets where every list takes one grid row, on a card of fixed height. */
export const ONE_ROW_MIN = 240;
/** The narrowest a tile gets otherwise. */
export const TILE_MIN = 280;

/** Heights compared unrounded differ by float noise; a hair of room absorbs it. */
const EPSILON = 0.01;

/** What the view measured, in px. */
export interface BoardMetrics {
  /** A tile's header, its padding included. */
  readonly head: number;
  /** A tile's add row, closed. */
  readonly add: number;
  /** The "+N more" line under a tile cut short. */
  readonly more: number;
  /** A tile's state line: loading, unavailable, all done. */
  readonly state: number;
  /** The board's gap between grid rows. */
  readonly gap: number;
}

/** A tile: each of its rows' heights, in drawn order. No rows draws its state line instead. */
export interface BoardTile {
  readonly rows: readonly number[];
  /** Whether it draws an add row, after its rows or before its state line. */
  readonly add?: boolean;
  /**
   * The add row's height as drawn, where it differs from a closed one's: open, holding a draft, or
   * with sent copies above it.
   */
  readonly addHeight?: number;
}

/**
 * The rows a tile draws at least: all of a list that holds at most one more than the floor, else
 * the floor.
 *
 * @param count - The rows the list holds
 * @param floor - `todos.all_min_rows`
 * @returns The rows it draws at least
 */
export function boardFloor(count: number, floor = BOARD_FLOOR): number {
  return count <= floor + 1 ? count : floor;
}

/**
 * A tile's height drawing its first rows, with its add row where it has one, and "+N more" when
 * that is not all of them.
 *
 * @param tile - The tile
 * @param count - The rows drawn
 * @param metrics - What was measured
 * @returns Its height
 */
export function tileHeight(tile: BoardTile, count: number, metrics: BoardMetrics): number {
  const head = metrics.head + (tile.add ? (tile.addHeight ?? metrics.add) : 0);
  if (!tile.rows.length) return head + metrics.state;
  let height = head;
  for (let at = 0; at < count; at += 1) height += tile.rows[at];
  return count < tile.rows.length ? height + metrics.more : height;
}

/**
 * The most rows a tile draws within a height, at most a ceiling: all of them where they fit
 * without "+N more", even where they would not fit with it.
 *
 * @param tile - The tile
 * @param height - The height it has
 * @param metrics - What was measured
 * @param ceiling - The most it may draw
 * @returns The rows
 */
export function fitRows(
  tile: BoardTile,
  height: number,
  metrics: BoardMetrics,
  ceiling = Infinity,
): number {
  const most = Math.min(tile.rows.length, ceiling);
  if (tileHeight(tile, most, metrics) <= height + EPSILON) return most;
  let count = 0;
  while (count < most - 1 && tileHeight(tile, count + 1, metrics) <= height + EPSILON) count += 1;
  return count;
}

/**
 * How many columns the board takes: on a card of fixed height, one per list where each tile stays
 * {@link ONE_ROW_MIN} wide; otherwise as many {@link TILE_MIN} columns as fit, one at least and
 * never more than there are lists.
 *
 * @param lists - The tiles drawn
 * @param width - The board's width
 * @param gap - The board's gap between columns
 * @param fixed - Whether the card's height is its own rather than its content's
 * @returns The columns
 */
export function boardColumns(lists: number, width: number, gap: number, fixed: boolean): number {
  if (lists < 1) return 1;
  const fits = (least: number) => Math.max(1, Math.floor((width + gap + EPSILON) / (least + gap)));
  if (fixed && lists <= fits(ONE_ROW_MIN)) return lists;
  return Math.min(lists, fits(TILE_MIN));
}

/**
 * Whether a column count still keeps every tile {@link ONE_ROW_MIN} wide at a width.
 *
 * @param columns - The columns
 * @param width - The board's width
 * @param gap - The board's gap between columns
 * @returns Whether it does
 */
export function columnsFit(columns: number, width: number, gap: number): boolean {
  return columns * ONE_ROW_MIN + (columns - 1) * gap <= width + EPSILON;
}

/**
 * The rows each tile draws, in configuration order.
 *
 * @param tiles - The tiles, in order
 * @param columns - The board's columns
 * @param room - The height the board has, or null where the card's height is its content's
 * @param metrics - What was measured
 * @param ceiling - The most rows a tile draws
 * @param floor - `todos.all_min_rows`
 * @returns Each tile's rows
 */
export function planBoard(
  tiles: readonly BoardTile[],
  columns: number,
  room: number | null,
  metrics: BoardMetrics,
  ceiling = Infinity,
  floor = BOARD_FLOOR,
): number[] {
  const floors = tiles.map((tile) => Math.min(boardFloor(tile.rows.length, floor), ceiling));
  if (room === null || !tiles.length) return floors;
  const across = Math.max(1, columns);
  const gridRows: number[][] = [];
  for (let at = 0; at < tiles.length; at += across) {
    gridRows.push(tiles.slice(at, at + across).map((_, offset) => at + offset));
  }
  const tallest = (members: number[], count: (index: number) => number) =>
    Math.max(...members.map((index) => tileHeight(tiles[index], count(index), metrics)));
  const need = gridRows.map((members) =>
    tallest(members, (index) => Math.min(tiles[index].rows.length, ceiling)),
  );
  const least = gridRows.map((members) => tallest(members, (index) => floors[index]));
  const available = room - metrics.gap * (gridRows.length - 1);
  const total = (heights: readonly number[]) => heights.reduce((sum, height) => sum + height, 0);
  let heights: number[];
  if (total(need) <= available + EPSILON) heights = need;
  else if (total(least) > available + EPSILON) return floors;
  else {
    // The largest level every grid row may grow to, each between its floor and all it holds.
    const at = (level: number) =>
      need.map((most, row) => Math.min(most, Math.max(least[row], level)));
    let low = Math.min(...least);
    let high = Math.max(...need);
    for (let step = 0; step < 40; step += 1) {
      const middle = (low + high) / 2;
      if (total(at(middle)) <= available + EPSILON) low = middle;
      else high = middle;
    }
    heights = at(low);
  }
  return tiles.map((tile, index) =>
    Math.max(floors[index], fitRows(tile, heights[Math.floor(index / across)], metrics, ceiling)),
  );
}
