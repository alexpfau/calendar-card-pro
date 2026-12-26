/**
 * How a wide List's days run in columns: how many stand side by side, how wide each is, and which
 * day, or which part of one, stands in which.
 *
 * The days run on from column to column as the text of a newspaper does: each column is filled to its
 * end, and a day that is not through there goes on at the top of the next. A card as tall as its
 * events has the columns as even as that allows, which makes it as low as it can be; one whose height
 * is set fills the first columns first. Where all of it takes more columns than are in view, they
 * scroll sideways.
 *
 * Works on heights alone, which `rendering/list-columns-controller.ts` reads from the page.
 * DOM-free, and it changes nothing it is given.
 */

/** Between two columns, in CSS pixels, the rule in its middle. */
export const COLUMN_GAP = 16;

/**
 * How much of the next column shows where the columns scroll, up to the card's edge, in CSS pixels;
 * up to one more for each column in view, whose widths are whole.
 */
export const COLUMN_PEEK = 48;

/**
 * The width no column goes past: with more room there is one more, which leaves each at least 250px.
 */
export const COLUMN_MAX = 400;

/** How far under the width a column came in at the card keeps it, so a scroll bar never flips it. */
const COUNT_HOLD = 16;

/** Kept free under every column where they scroll, for the line saying that a day goes on. */
export const COLUMN_FOOT = 18;

/**
 * The most columns `agenda.list.columns` allows.
 *
 * @param value - The option as written
 * @returns 1 to 4, no limit for `auto`, or undefined where nothing usable is written
 */
export function columnsLimit(value: unknown): number | undefined {
  if (value === 'auto') return Infinity;
  const count = typeof value === 'string' ? Number(value) : value;
  return typeof count === 'number' && [1, 2, 3, 4].includes(count) ? count : undefined;
}

/** The columns' own box: how wide it is, and what it keeps clear at each end. */
export interface ColumnsBox {
  readonly width: number;
  readonly start: number;
  readonly end: number;
}

/** What one count of columns leaves each. */
export interface ColumnFit {
  readonly count: number;
  readonly width: number;
}

function widthOf(box: ColumnsBox, count: number, scrolls: boolean): number {
  const gaps = scrolls ? count * COLUMN_GAP + COLUMN_PEEK : (count - 1) * COLUMN_GAP + box.end;
  return (box.width - box.start - gaps) / count;
}

/**
 * How many columns stand in a box, and how wide: the fewest that keep each within
 * {@link COLUMN_MAX}, at least two. Width no column can take stays at the inline end.
 *
 * @param box - The box
 * @param scrolls - Whether they scroll sideways, and so show {@link COLUMN_PEEK} of the next
 * @param most - The most the author allows
 * @param held - How many it draws now, or 0; kept a little under the width it came in at
 * @returns The count and the width
 */
export function fitColumns(box: ColumnsBox, scrolls: boolean, most: number, held = 0): ColumnFit {
  const fewest = (width: number): number => {
    const at = { ...box, width };
    let count = 2;
    while (count < most && widthOf(at, count, scrolls) > COLUMN_MAX) count += 1;
    return count;
  };
  const now = fewest(box.width);
  const count = held > now ? Math.min(held, fewest(box.width + COUNT_HOLD)) : now;
  return { count, width: columnWidth(box, count, scrolls) };
}

/**
 * How wide each of a number of columns is. Where they scroll they share all there is, so that the
 * next one always shows about as much as {@link COLUMN_PEEK} says: an author who allows fewer than would
 * fit then has them wider than {@link COLUMN_MAX}.
 *
 * @param box - Their box
 * @param count - How many
 * @param scrolls - Whether they scroll sideways
 * @returns The width, in whole pixels so that no text is drawn between two
 */
export function columnWidth(box: ColumnsBox, count: number, scrolls: boolean): number {
  const width = widthOf(box, count, scrolls);
  return Math.floor(scrolls ? width : Math.min(COLUMN_MAX, width));
}

/** One day's heights at the columns' width, in CSS pixels. */
export interface DayHeights {
  /** Each row's own. */
  readonly rows: readonly number[];
  /** Between two rows. */
  readonly gap: number;
  /** The date beside them, which a day is never lower than. */
  readonly date: number;
  /** The date where the day goes on at the top of a column. */
  readonly again: number;
  /** What stands above the day under another day of its column. */
  readonly lead: number;
  /** What stands above it at the top of a column. */
  readonly top: number;
  /** Whether its first rows were on the page before, so that it starts as one that goes on. */
  readonly goesOn?: boolean;
}

/** A run of one day's rows in one column. */
export interface DayPart {
  /** The day, by its place in the window. */
  readonly day: number;
  /** Its first row here, and the one after its last. */
  readonly from: number;
  readonly to: number;
}

/** The days in their columns. */
export interface ColumnsPlan {
  /** Whether there are more columns than are in view. */
  readonly scrolls: boolean;
  readonly columns: ReadonlyArray<readonly DayPart[]>;
  /** The tallest column. */
  readonly height: number;
}

/** How tall a run of a day's rows is, the date beside it. */
function bodyHeight(day: DayHeights, from: number, to: number): number {
  let rows = Math.max(0, to - from - 1) * day.gap;
  for (let at = from; at < to; at += 1) rows += day.rows[at];
  return Math.max(rows, from > 0 || day.goesOn ? day.again : day.date);
}

/** What stands above a part: nothing over one that goes on. */
function above(day: DayHeights, from: number, first: boolean): number {
  if (from > 0) return 0;
  return first ? day.top : day.lead;
}

function columnHeight(days: readonly DayHeights[], parts: readonly DayPart[]): number {
  return parts.reduce(
    (sum, { day, from, to }, at) =>
      sum + above(days[day], from, at === 0) + bodyHeight(days[day], from, to),
    0,
  );
}

const tallest = (days: readonly DayHeights[], columns: ColumnsPlan['columns']) =>
  Math.max(0, ...columns.map((parts) => columnHeight(days, parts)));

/**
 * How far a column stops short of its end so that a day doesn't go on with a single item: not at all;
 * by one item, which goes along, where two still stay; or, for a day of three, by the whole day.
 */
type Care = 'none' | 'item' | 'day';

/**
 * Fills columns of one height, one after the other, with as many as it takes.
 *
 * A day starts in a column only where its date and first two items fit there, or the whole of it;
 * otherwise it moves on. What is left of it goes on at the top of the next. An item taller than a
 * column keeps one alone.
 *
 * @param days - The days
 * @param height - The columns' height
 * @param care - What is done so that no day goes on with a single item
 * @returns The columns
 */
export function fillColumns(
  days: readonly DayHeights[],
  height: number,
  care: Care = 'item',
): DayPart[][] {
  const columns: DayPart[][] = [];
  let column: DayPart[] = [];
  let used = 0;
  const next = () => {
    columns.push(column);
    column = [];
    used = 0;
  };
  days.forEach((day, index) => {
    const all = day.rows.length;
    let from = 0;
    do {
      const first = column.length === 0;
      const start = used + above(day, from, first);
      const fits = (to: number) => start + bodyHeight(day, from, to) <= height;
      let to = all;
      while (to > from && !fits(to)) to -= 1;
      if (first && to === from) to = Math.min(from + 1, all);
      else if (!first && to < Math.min(from + 2, all)) {
        next();
        continue;
      }
      if (care !== 'none' && all - to === 1) {
        if (to - from > 2) to -= 1;
        else if (care === 'day' && !first) {
          next();
          continue;
        }
      }
      column.push({ day: index, from, to });
      used = start + bodyHeight(day, from, to);
      from = to;
      if (from < all) next();
    } while (from < all);
  });
  if (column.length > 0) columns.push(column);
  return columns;
}

/**
 * The items a day has alone in a column though it has more: those it goes on after, which a column too
 * low for two leaves there, and those it ends with.
 */
function loneItems(days: readonly DayHeights[], { columns }: ColumnsPlan) {
  const lone = columns.flat().filter(({ day, from, to }) => {
    return to - from === 1 && days[day].rows.length > 1;
  });
  return {
    before: lone.filter(({ day, to }) => to < days[day].rows.length).length,
    // How tall the tallest is that a day ends with, the gap over it included; 0 for none.
    lastPx: Math.max(
      0,
      ...lone
        .filter(({ day, to }) => to === days[day].rows.length)
        .map(({ day, from }) => days[day].rows[from] + days[day].gap),
    ),
  };
}

/**
 * The days with everything in view, or null where they take more room than there is.
 *
 * @param days - The days' heights at the width the columns have without scrolling
 * @param count - How many columns are in view
 * @param room - How tall a column may be
 * @param fills - Whether the columns are as tall as the room whatever they hold, so that the first
 *   are filled first, rather than as low as everything fits in them
 * @returns The plan
 */
export function planInView(
  days: readonly DayHeights[],
  count: number,
  room: number,
  fills: boolean,
): ColumnsPlan | null {
  const fill = (height: number, care: Care): ColumnsPlan | null => {
    const columns = fillColumns(days, height, care);
    const taken = tallest(days, columns);
    const plan = { scrolls: false, columns, height: taken };
    if (columns.length > count || taken > height) return null;
    return care === 'day' && loneItems(days, plan).lastPx > 0 ? null : plan;
  };
  const lowest = (care: Care): ColumnsPlan | null => {
    let plan = fill(room, care);
    if (!plan || fills) return plan;
    // A lower card never costs a date its second item.
    const { before } = loneItems(days, plan);
    let low = 0;
    let high = Math.ceil(room);
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      const lower = fill(middle, care);
      if (lower && loneItems(days, lower).before <= before) [high, plan] = [middle, lower];
      else low = middle;
    }
    return plan;
  };
  // Never at the price of a column that is out of view.
  const plan = lowest('item') ?? lowest('none');
  const alonePx = plan && !fills ? loneItems(days, plan).lastPx : 0;
  if (!plan || alonePx === 0) return plan;
  // A card that takes its height from its days grows by that one item instead, never by more.
  const whole = lowest('day');
  return whole && whole.height <= plan.height + alonePx ? whole : plan;
}

/**
 * The days in as many columns as they take, each filled to the room there is above the line at its
 * foot.
 *
 * @param days - The days' heights at the width the columns have where they scroll
 * @param room - How tall a column may be, its foot included
 * @returns The plan
 */
export function planScrolling(days: readonly DayHeights[], room: number): ColumnsPlan {
  const columns = fillColumns(days, room - COLUMN_FOOT);
  return { scrolls: true, columns, height: room };
}

/** Where a page starts: a day of the window, and its first row there. */
export interface PageStart {
  readonly day: number;
  readonly row: number;
}

/**
 * Where the page after this one starts: with the first day not wholly in view at the forward edge,
 * whole. Days scrolled past don't count. A day too tall for a page, which would never end if each
 * page started it again, goes on at its first item not yet seen.
 *
 * @param plan - The columns
 * @param first - The first column in view
 * @param count - How many are in view
 * @returns The start, or null where the window's end is in view
 */
export function nextPageStart(plan: ColumnsPlan, first: number, count: number): PageStart | null {
  const unseen = plan.columns[first + count]?.[0];
  if (!unseen) return null;
  // One that fills the page from its first column on and still goes on would not fit one of its own.
  const { day, from } = unseen;
  return { day, row: plan.columns[first][0].day === day ? from : 0 };
}
