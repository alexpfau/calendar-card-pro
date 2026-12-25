/**
 * How many months stand side by side, how wide each is and how high its days are: numbers from the
 * room the card has. Everything grows with the text.
 */

import type { ColumnSizes } from './columns-place';

/** The months of a year, which is the most there are side by side. */
const YEAR = 12;

/** The room before the first month and after the last, where the next ones show. */
export const INSET = 16;

/** The width a month has at the least: by itself, where someone asks for more, and on tall rows. */
const AUTO = 150;
const LEAST = 96;
const LEAST_TALL = 84;

/** The height of a day: the least, the most, and where nothing says how high the card is. */
const ROW = { least: 16, most: 56, own: 24 } as const;

/** From which height a day's text is larger, and below which it is smaller. */
const TALL = 40;
const LOW = 20;

/** From which width a month's name is written out, and a tall row holds its day beside its date. */
export const NAMED = 112;

/** The height of the months' names, which stay as the days scroll. */
const HEAD = 28;

/** The days of the longest month. */
const DAYS = 31;

/** The room it is worked out from. */
export interface ColumnsRoom {
  readonly width: number;
  /** The height the events area leaves it, or null where it is as high as it needs. */
  readonly room: number | null;
  /** Whether it may take less than that. */
  readonly most: boolean;
  /** The text's size over the card's own. */
  readonly scale: number;
  /** The months asked for, or undefined for as many as stay readable. */
  readonly asked: number | undefined;
}

/** What came of it, in pixels. */
export interface ColumnsFit {
  readonly count: number;
  /** The most months there is room for. */
  readonly most: number;
  /** A month's width, which may be a fraction so that they fill the card. */
  readonly month: number;
  readonly head: number;
  /** The height of the whole, and whether its days scroll in it. */
  readonly height: number;
  readonly scrolls: boolean;
  readonly sizes: ColumnSizes;
  /** The size of titles. */
  readonly title: number;
}

/**
 * The months an author asks for.
 *
 * @param months - `year.month_columns.months` as written
 * @returns The number, 1 to 12, or undefined for `auto` and for what is no number
 */
export function askedMonths(months: unknown): number | undefined {
  const count = typeof months === 'string' && months.trim() !== '' ? Number(months) : months;
  return typeof count === 'number' && Number.isFinite(count)
    ? Math.min(YEAR, Math.max(1, Math.floor(count)))
    : undefined;
}

/**
 * Works it out.
 *
 * @param room - The room
 * @returns The months and their sizes
 */
export function fitColumns({ width, room: height, most, scale, asked }: ColumnsRoom): ColumnsFit {
  const head = Math.round(HEAD * scale);
  const low = Math.round(ROW.least * scale);
  const own = Math.round(ROW.own * scale);
  const tallest = Math.round(ROW.most * scale);
  const shared = height === null ? own : Math.floor((height - head) / DAYS);
  const row = Math.max(low, Math.min(most ? own : tallest, shared));
  const at = row / scale;

  const room = Math.max(0, width - 2 * INSET);
  const least = (at >= TALL ? LEAST_TALL : LEAST) * scale;
  const fitting = (each: number) => Math.min(YEAR, Math.max(1, Math.floor(room / each)));
  const ceiling = fitting(least);
  // A pixel between two months is no width of either.
  const count = asked === undefined ? fitting(AUTO * scale + 1) : Math.min(asked, ceiling);
  const month = room / count;

  const tier = (tall: number, usual: number, small: number) =>
    at >= TALL ? tall : at < LOW ? small : usual;
  const px = (each: number) => Math.round(each * scale);
  // On a narrow, tall row the date has a line of its own.
  const stacked = at >= TALL && month < NAMED * scale;
  const tallness = head + DAYS * row;
  return {
    count,
    most: ceiling,
    month,
    head,
    height: height === null ? tallness : most ? Math.min(height, tallness) : height,
    scrolls: height !== null && tallness > height,
    sizes: {
      width: Math.floor(month) - 1,
      row,
      date: px(stacked ? 8 : 38),
      stacked,
      mark: Math.min(row - 2, px(tier(20, 18, 14))),
      face: px(tier(16, 13, 12)),
      bar: px(tier(20, 17, 16)),
      pitch: px(tier(24, 20, 19)),
      icon: px(14),
      scale,
    },
    title: px(tier(12, 11, 11)),
  };
}
