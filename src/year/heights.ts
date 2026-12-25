/**
 * How tall the Planner's months are: the one place that decides it, asked by everything that draws.
 *
 * **The size of the lines comes from the room alone, never from the events**, so a trip more changes
 * no text. A busy year then draws fewer rows of bars, and where that isn't enough it scrolls. What
 * comes out never reaches past the room that went in, so a card whose height follows its content
 * settles at the first answer.
 */

/** One size of the Planner, in pixels at the card's own text size. */
export interface PlannerSize {
  /** A month with one row of bars. */
  readonly month: number;
  /** Its lines: the weekdays, what is on single days, and each row of bars. */
  readonly weekday: number;
  readonly marks: number;
  readonly bars: number;
}

/** From the largest, which a card that grows with its content draws, to the smallest that is read. */
const SIZES: ReadonlyArray<PlannerSize> = [
  { month: 76, weekday: 18, marks: 28, bars: 28 },
  { month: 66, weekday: 16, marks: 24, bars: 24 },
  { month: 57, weekday: 14, marks: 21, bars: 20 },
  { month: 46, weekday: 12, marks: 16, bars: 16 },
];

/** The dates over the months. */
const DATES = 24;

/** The most a month is stretched to where the room is larger. */
const TALLEST = 100;

/** The rows of bars a year drops to before it scrolls. */
const FEW_ROWS = 2;

/** What the months' heights are decided from. */
export interface HeightsAsk {
  /** What the events area leaves them, in pixels, or null for as much as they need. */
  readonly room: number | null;
  /** Whether that is the most they may take rather than what they fill. */
  readonly most?: boolean;
  /** The text's size over the card's own, 1 for that. */
  readonly scale: number;
  /** The rows of bars each month has, one at least. */
  readonly rows: ReadonlyArray<number>;
  /** `year.max_rows`: the most rows a month draws, 0 for as many as it has. */
  readonly maxRows: number;
}

/** What was decided, in whole pixels. */
export interface PlannerHeights {
  readonly size: PlannerSize;
  readonly dates: number;
  readonly months: ReadonlyArray<number>;
  /** The most rows of bars a month draws, 0 for as many as it has. */
  readonly rows: number;
  /** Whether the year is taller than its room. */
  readonly scrolls: boolean;
}

/**
 * Decides them.
 *
 * @param ask - What from
 * @returns The heights
 */
export function plannerHeights({ room, most, scale, rows, maxRows }: HeightsAsk): PlannerHeights {
  const at = (px: number) => Math.round(px * scale);
  const sized = (size: PlannerSize): PlannerSize => ({
    month: at(size.month),
    weekday: at(size.weekday),
    marks: at(size.marks),
    bars: at(size.bars),
  });
  const dates = at(DATES);
  const free = room === null ? Infinity : room - dates;
  const sizes = SIZES.map(sized);
  const fits = sizes.find((size) => size.month * rows.length <= free);
  const size = fits ?? sizes[0];
  const drawn = (cap: number) =>
    rows.map(
      (each) => size.month + ((cap > 0 ? Math.min(each, cap) : Math.max(each, 1)) - 1) * size.bars,
    );
  const sum = (months: ReadonlyArray<number>) => months.reduce((total, each) => total + each, 0);
  let cap = maxRows > 0 ? Math.max(maxRows, FEW_ROWS) : 0;
  let months = drawn(cap);
  if (fits && sum(months) > free) {
    cap = FEW_ROWS;
    months = drawn(cap);
  }
  const left = free - sum(months);
  if (left > 0 && Number.isFinite(left) && !most) {
    const each = Math.min(left / months.length, at(TALLEST) - size.month);
    // Whole pixels, so every month's lines stay sharp: the first ones take what doesn't divide.
    const whole = Math.max(0, Math.floor(each));
    const over = each === left / months.length ? Math.floor(left - whole * months.length) : 0;
    months = months.map((px, index) => px + whole + (index < over ? 1 : 0));
  }
  return { size, dates, months, rows: cap, scrolls: left < 0 };
}
