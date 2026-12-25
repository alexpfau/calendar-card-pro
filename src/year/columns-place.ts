/**
 * Where a month's events stand where months are columns side by side: what is on one day on that day's
 * row, trips upright at the month's far edge, one beside another where they share days, their titles
 * turned along them. Numbers and measured words only, as in the Planner's `place.ts`.
 */

import { HINTS, SAYS, groups, stack, start, titlesByEntry } from './place';
import type { MonthPlan, YearRun, YearTint } from './plan';
import type { CalendarEventData } from '../config/types';
import { graphemes } from '../todos/avatar';

/** The sizes a month is placed in, in pixels. */
export interface ColumnSizes {
  /** A month's width, and a day's height. */
  readonly width: number;
  readonly row: number;
  /** What a day's number and weekday take at the start of its row. */
  readonly date: number;
  /** The face of what is on one day and a trip's, a trip's width, and from one trip to the next. */
  readonly mark: number;
  readonly face: number;
  readonly bar: number;
  readonly pitch: number;
  /** The small icon of what repeats, beside something else. */
  readonly icon: number;
  /** The text's size over the card's own. */
  readonly scale: number;
}

/** What words measure on one line, in pixels. */
export interface ColumnWords {
  /** A title. */
  title(text: string): number;
  /** The name of what repeats, in a lighter weight. */
  name(text: string): number;
}

/** A title on a day's row, over two rows where it has a second line. */
export interface ColumnTitle {
  readonly text: string;
  readonly second?: string;
  readonly width: number;
}

/** A trip, upright over its days. */
export interface ColumnBar {
  readonly run: YearRun;
  /** Its place from the month's far edge, from 0. */
  readonly lane: number;
  /** Its title along it, as long as it says something there. */
  readonly title?: ColumnTitle;
  /** Whether its face is drawn: not where its title needs the room. */
  readonly face: boolean;
}

/** What had no place of its own, over the days it covers. */
export interface ColumnPill {
  readonly from: number;
  readonly to: number;
  readonly lane: number;
  readonly events: ReadonlyArray<CalendarEventData>;
}

/** What is on one day, the first of it. */
export interface ColumnMark {
  readonly day: number;
  readonly event: CalendarEventData;
  readonly repeats: boolean;
  /** What repeats on a day with something else, or on one whose row a shade's name took. */
  readonly aside?: CalendarEventData;
  readonly title?: ColumnTitle;
}

/** Days a calendar shades. */
export interface ColumnTint {
  readonly tint: YearTint;
  readonly name?: ColumnTitle & { readonly day: number };
}

/** A month, placed. */
export interface PlacedColumn {
  readonly bars: ReadonlyArray<ColumnBar>;
  readonly pills: ReadonlyArray<ColumnPill>;
  readonly marks: ReadonlyArray<ColumnMark>;
  readonly tints: ReadonlyArray<ColumnTint>;
}

/** The room at a month's far edge, between two things, and for a few letters of a title. */
export const EDGE = 4;
const GAP = 5;
const LETTERS = 44;

/** The fewest trips side by side a month has room for, whatever its width. */
const LEAST_LANES = 2;

/** The fewest letters a cut title is worth. */
const LEAST_LETTERS = 3;

/** Whether a room shows enough of a title: all of it, or a few letters. */
function says(text: string, room: number, width: (text: string) => number): boolean {
  if (text === '') return false;
  return width(text) <= room || width(`${[...text].slice(0, LEAST_LETTERS).join('')}…`) <= room;
}

/**
 * A title as far as it goes into a room, with an ellipsis. A line turned upright is cut here and not
 * by its style, since WebKit draws the style's ellipsis wrongly there.
 */
function cut(text: string, room: number, width: (text: string) => number): string {
  if (width(text) <= room) return text;
  const signs = graphemes(text);
  const shown = () => `${signs.join('').trimEnd()}…`;
  do signs.pop();
  while (signs.length > 0 && width(shown()) > room);
  return shown();
}

/** A title whole over two lines, broken where the longer one is shortest, or undefined. */
function broken(
  text: string,
  rooms: readonly [number, number],
  width: (text: string) => number,
): readonly [string, string] | undefined {
  const words = text.split(' ');
  const ways = words.slice(1).map((_, at) => {
    const lines = [words.slice(0, at + 1).join(' '), words.slice(at + 1).join(' ')] as const;
    return { lines, widths: lines.map(width) };
  });
  const [best] = ways
    .filter(({ widths }) => widths.every((each, at) => each <= rooms[at]))
    .sort((a, b) => Math.max(...a.widths) - Math.max(...b.widths));
  return best?.lines;
}

/**
 * How many trips a month has room for side by side, beside a day's face and some letters.
 *
 * @param sizes - The sizes
 * @param most - `year.max_rows`, 0 for no limit of the author's
 * @returns The number, two at the least
 */
export function lanesIn({ width, date, mark, pitch, scale }: ColumnSizes, most: number): number {
  const fit = Math.floor((width - date - mark - LETTERS * scale) / pitch);
  return Math.max(LEAST_LANES, most > 0 ? Math.min(most, fit) : fit);
}

/**
 * Places a month.
 *
 * @param plan - What it holds (`planYear`)
 * @param most - The most trips side by side, 0 for as many as fit
 * @param sizes - The sizes it is drawn in
 * @param words - What its words measure
 * @returns Where everything stands
 */
export function placeColumn(
  { runs, tints, days }: MonthPlan,
  most: number,
  sizes: ColumnSizes,
  words: ColumnWords,
): PlacedColumn {
  const { width, row, date, mark, face, pitch, icon, scale } = sizes;
  const [edge, gap] = [EDGE * scale, GAP * scale];
  const cap = lanesIn(sizes, most);
  const lanes = stack(runs, cap);
  const pills: ColumnPill[] = [];
  if (lanes[cap - 1]) {
    // The last place holds what fits it, and "+N" over the days that would hold two or more.
    lanes[cap - 1] = groups(lanes[cap - 1]).flatMap((group) => {
      if (group.runs.length === 1) return group.runs;
      const events = group.runs.map(({ event }) => event);
      pills.push({ from: group.from, to: group.to, lane: cap - 1, events });
      return [];
    });
  }

  // How far from the far edge each day is taken, which is where what is on its row ends.
  const covers = (day: number) => (each: { from: number; to: number }) =>
    each.from <= day && day <= each.to;
  const taken = days.map((_, index) =>
    Math.max(
      0,
      ...lanes.map((lane, at) => (lane.some(covers(index + 1)) ? at + 1 : 0)),
      ...pills.map((pill) => (covers(index + 1)(pill) ? pill.lane + 1 : 0)),
    ),
  );
  const endOf = (day: number) => width - edge - taken[day - 1] * pitch;
  const full = new Set<number>();

  const titles = titlesByEntry();
  const marks = days.flatMap(({ once, repeats }, index): ColumnMark[] => {
    const event = once[0] ?? repeats[0];
    if (!event) return [];
    const day = index + 1;
    full.add(day);
    const isRepeat = once.length === 0;
    const aside = isRepeat ? undefined : repeats[0];
    const text = event.summary ?? '';
    const room = endOf(day) - date - mark - gap - (aside ? icon + gap : 0);
    // What repeats is named once a month and whole, what happens once wherever it says something.
    const fits = isRepeat
      ? text !== '' && !titles(event).has(text) && words.name(text) <= room
      : says(text, room, words.title);
    if (isRepeat && fits) titles(event).add(text);
    return [
      {
        day,
        event,
        repeats: isRepeat,
        ...(aside && { aside }),
        ...(fits && { title: { text, width: room } }),
      },
    ];
  });

  /** A shade's name on the first of its days that shows it whole, on one row or over two. */
  const wholeOn = (
    text: string,
    { from, to }: YearRun,
    isFree: (day: number) => boolean,
    roomOn: (day: number) => number,
  ): (ColumnTitle & { day: number }) | undefined => {
    for (let day = from; day <= to; day++) {
      if (!isFree(day) || words.title(text) > roomOn(day)) continue;
      full.add(day);
      return { text, width: roomOn(day), day };
    }
    for (let day = from; day < to; day++) {
      if (!isFree(day) || !isFree(day + 1)) continue;
      const lines = broken(text, [roomOn(day), roomOn(day + 1)], words.title);
      if (!lines) continue;
      full.add(day).add(day + 1);
      const wide = Math.max(roomOn(day), roomOn(day + 1));
      return { text: lines[0], second: lines[1], width: wide, day };
    }
    return undefined;
  };

  const shades = tints.map((tint): ColumnTint => {
    const text = tint.event.summary ?? '';
    if (text === '') return { tint };
    const roomOn = (day: number) => endOf(day) - date - gap;
    const whole = wholeOn(text, tint, (day) => !full.has(day), roomOn);
    if (whole) return { tint, name: whole };
    for (let day = tint.from; day <= tint.to; day++) {
      if (full.has(day) || !says(text, roomOn(day), words.title)) continue;
      full.add(day);
      return { tint, name: { text, width: roomOn(day), day } };
    }
    // Each of its days holds something. What only repeats gives way, to its icon at the row's end.
    for (let day = tint.from; day <= tint.to; day++) {
      const at = marks.findIndex((each) => each.day === day && each.repeats);
      const room = roomOn(day) - icon - gap;
      if (at < 0 || !says(text, room, words.title)) continue;
      const { event } = marks[at];
      marks[at] = { day, event, repeats: true, aside: event };
      return { tint, name: { text, width: room, day } };
    }
    return { tint };
  });

  // A trip's title is in the trip or nowhere, by the rule the Planner's bars have: as soon as it says
  // something there, and its face gives way to it.
  const bars = lanes.flatMap((lane, at) =>
    lane.map((run): ColumnBar => {
      const text = run.event.summary ?? '';
      const long = (run.to - run.from + 1) * row - 2 - 2 * edge;
      const least = (signs: number) => Math.min(words.title(text), words.title(start(text, signs)));
      const beside = long - face - edge;
      const drawn = { run, lane: at };
      const title = (width: number) => ({ text: cut(text, width, words.title), width });
      if (text === '') return { ...drawn, face: true };
      if (beside >= least(SAYS)) return { ...drawn, face: true, title: title(beside) };
      return long >= least(SAYS) || long >= least(HINTS)
        ? { ...drawn, face: false, title: title(long) }
        : { ...drawn, face: true };
    }),
  );

  return { bars, pills, marks, tints: shades };
}
