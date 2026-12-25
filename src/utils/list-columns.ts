/**
 * How a wide List's days run in columns: how many stand side by side, how wide each is, and which
 * day, or which part of one, stands in which.
 *
 * While everything in the window fits, each column starts with a new day, the days spread so that
 * the card is as low as it can be. Only where that is taller than there is room for are the days
 * run on from column to column and a day divided. Where even that takes more columns than are in
 * view, they are filled to the room there is and scroll sideways.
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
  /**
   * `whole`: a new day at the top of each column. `divided`: everything in view, a day running on
   * where it must. `scrolls`: more columns than are in view.
   */
  readonly kind: 'whole' | 'divided' | 'scrolls';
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
 * Fills columns of one height, one after the other, with as many as it takes.
 *
 * A day starts in a column only where its date and first two items fit there, or the whole of it;
 * otherwise it moves on. What is left of it goes on at the top of the next. An item taller than a
 * column keeps one alone.
 *
 * @param days - The days
 * @param height - The columns' height
 * @returns The columns
 */
export function fillColumns(days: readonly DayHeights[], height: number): DayPart[][] {
  const columns: DayPart[][] = [];
  let column: DayPart[] = [];
  let used = 0;
  const next = () => {
    columns.push(column);
    column = [];
    used = 0;
  };
  days.forEach((day, index) => {
    let from = 0;
    do {
      const first = column.length === 0;
      const start = used + above(day, from, first);
      const fits = (to: number) => start + bodyHeight(day, from, to) <= height;
      let to = day.rows.length;
      while (to > from && !fits(to)) to -= 1;
      if (first && to === from) to = Math.min(from + 1, day.rows.length);
      else if (!first && to < Math.min(from + 2, day.rows.length)) {
        next();
        continue;
      }
      column.push({ day: index, from, to });
      used = start + bodyHeight(day, from, to);
      from = to;
      if (from < day.rows.length) next();
    } while (from < day.rows.length);
  });
  if (column.length > 0) columns.push(column);
  return columns;
}

/**
 * Whole days over a number of columns, in order: the tallest column as low as it can be, and among
 * equals the most even.
 *
 * @param days - The days, at least as many as the columns
 * @param count - How many columns, each with at least one day
 * @returns The columns
 */
export function spreadDays(days: readonly DayHeights[], count: number): DayPart[][] {
  const whole = (day: number): DayPart => ({ day, from: 0, to: days[day].rows.length });
  // What a column of the days `from` to `to` takes, summed from each first day on.
  const heights = days.map((_day, from) => {
    const until: number[] = [];
    let sum = 0;
    for (let at = from; at < days.length; at += 1) {
      sum += above(days[at], 0, at === from) + bodyHeight(days[at], 0, days[at].rows.length);
      until.push(sum);
    }
    return until;
  });
  type Best = { readonly tallest: number; readonly squares: number; readonly cut: number };
  const better = (a: Best, b: Best | undefined) =>
    !b || a.tallest < b.tallest || (a.tallest === b.tallest && a.squares < b.squares);
  // By column, then by first day: the best way to spread that day and all after it over the
  // columns left.
  let after: (Best | undefined)[] = days.map((_day, from) => {
    const height = heights[from][days.length - 1 - from];
    return { tallest: height, squares: height ** 2, cut: days.length };
  });
  const rows = [after];
  for (let left = 2; left <= count; left += 1) {
    const previous = after;
    after = days.map((_day, from) => {
      let best: Best | undefined;
      for (let cut = from + 1; cut <= days.length - left + 1; cut += 1) {
        const rest = previous[cut];
        if (!rest) continue;
        const height = heights[from][cut - 1 - from];
        const found = {
          tallest: Math.max(height, rest.tallest),
          squares: height ** 2 + rest.squares,
          cut,
        };
        if (better(found, best)) best = found;
      }
      return best;
    });
    rows.push(after);
  }
  const columns: DayPart[][] = [];
  let from = 0;
  for (let left = count; left >= 1; left -= 1) {
    const cut = rows[left - 1][from]?.cut ?? days.length;
    const column: DayPart[] = [];
    for (; from < cut; from += 1) column.push(whole(from));
    columns.push(column);
  }
  return columns;
}

/**
 * The days with everything in view, or null where they take more room than there is.
 *
 * @param days - The days' heights at the width the columns have without scrolling
 * @param count - How many columns are in view
 * @param room - How tall a column may be
 * @returns The plan
 */
export function planInView(
  days: readonly DayHeights[],
  count: number,
  room: number,
): ColumnsPlan | null {
  if (days.length === 0) return { kind: 'whole', columns: [], height: 0 };
  const whole = spreadDays(days, Math.min(count, days.length));
  const height = tallest(days, whole);
  if (height <= room) return { kind: 'whole', columns: whole, height };

  let columns = fillColumns(days, room);
  if (columns.length > count || tallest(days, columns) > room) return null;
  // As low as everything still fits.
  let low = 0;
  let high = Math.ceil(room);
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    const lower = fillColumns(days, middle);
    if (lower.length <= count && tallest(days, lower) <= middle) {
      high = middle;
      columns = lower;
    } else low = middle;
  }
  return { kind: 'divided', columns, height: tallest(days, columns) };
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
  return { kind: 'scrolls', columns, height: room };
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
