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
  /** What repeats, where its icon has a line of its own under the weekday, else 0. */
  readonly icons: number;
  readonly marks: number;
  readonly bars: number;
  /** A mark's face and a bar's, and a bar itself. */
  readonly face: number;
  readonly barFace: number;
  readonly bar: number;
  /** The line under days a calendar shades, for which every bar leaves room; 0 without any. */
  readonly foot: number;
  /** The titles' text and the weekdays'. */
  readonly title: number;
  readonly letters: number;
}

const size = (
  month: number,
  [weekday, icons, marks, bars]: readonly [number, number, number, number],
  [face, barFace, bar]: readonly [number, number, number],
  [title, letters]: readonly [number, number],
): PlannerSize => ({
  month,
  weekday,
  icons,
  marks,
  bars,
  face,
  barFace,
  bar,
  foot: 0,
  title,
  letters,
});

/** The smallest that is read. It has no line to spare for what repeats. */
const SMALLEST = size(46, [12, 0, 16, 16], [16, 14, 15], [13, 10]);

/** From the largest, which a card that grows with its content draws. */
const SIZES: ReadonlyArray<PlannerSize> = [
  size(76, [18, 0, 28, 28], [20, 18, 24], [13, 11]),
  size(66, [16, 0, 24, 24], [18, 16, 21], [13, 11]),
  size(57, [14, 0, 21, 20], [16, 14, 18], [13, 11]),
  SMALLEST,
];

/** The same months where days are too narrow for an icon beside the weekday, and something repeats. */
const WITH_ICONS: ReadonlyArray<PlannerSize> = [
  size(76, [14, 16, 20, 25], [18, 16, 22], [13, 10]),
  size(66, [13, 15, 17, 20], [16, 14, 18], [13, 10]),
  size(57, [12, 14, 16, 14], [16, 12, 13], [12, 10]),
  SMALLEST,
];

/** The same size with a line at the foot, which no bar covers: what is under a bar, else some of it. */
const withFoot = (each: PlannerSize): PlannerSize => {
  const foot = Math.min(3, Math.max(2, each.bars - each.bar));
  return { ...each, foot, bar: Math.min(each.bar, each.bars - foot) };
};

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
  /** Whether what repeats needs a line under the weekday. A month is as high either way. */
  readonly iconLine?: boolean;
  /** Whether a calendar shades days, which takes a line at every month's foot. */
  readonly tinted?: boolean;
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
export function plannerHeights({
  room,
  most,
  scale,
  rows,
  maxRows,
  iconLine,
  tinted,
}: HeightsAsk): PlannerHeights {
  const at = (px: number) => Math.round(px * scale);
  const sized = (each: PlannerSize) =>
    Object.fromEntries(
      Object.entries(each).map(([line, px]) => [line, at(px as number)]),
    ) as unknown as PlannerSize;
  const dates = at(DATES);
  const free = room === null ? Infinity : room - dates;
  const own = iconLine ? WITH_ICONS : SIZES;
  const sizes = (tinted ? own.map(withFoot) : own).map(sized);
  const fits = sizes.find(({ month }) => month * rows.length <= free);
  const drawnAt = fits ?? sizes[0];
  const drawn = (cap: number) =>
    rows.map(
      (each) =>
        drawnAt.month + ((cap > 0 ? Math.min(each, cap) : Math.max(each, 1)) - 1) * drawnAt.bars,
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
    const each = Math.min(left / months.length, at(TALLEST) - drawnAt.month);
    // Whole pixels, so every month's lines stay sharp: the first ones take what doesn't divide.
    const whole = Math.max(0, Math.floor(each));
    const over = each === left / months.length ? Math.floor(left - whole * months.length) : 0;
    months = months.map((px, index) => px + whole + (index < over ? 1 : 0));
  }
  return { size: drawnAt, dates, months, rows: cap, scrolls: left < 0 };
}
