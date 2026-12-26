/**
 * Where a month's events stand where months are columns side by side: what is on one day on that day's
 * row, trips upright at the month's far edge, one beside another where they share days, their titles
 * turned along them. Numbers and measured words only, as in the Planner's `place.ts`.
 */

import { HINTS, SAYS, groups, stack, start, titlesByEntry } from './place';
import type { MonthPlan, YearRun, YearTint } from './plan';
import { FINGER } from './targets';
import type { CalendarEventData } from '../config/types';
import { graphemes } from '../todos/avatar';

/** The sizes a month is placed in, in pixels. */
export interface ColumnSizes {
  /** A month's width, and a day's height. */
  readonly width: number;
  readonly row: number;
  /** Where what is on a day begins on its row: after the day's number and weekday, or under them. */
  readonly date: number;
  readonly stacked: boolean;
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
  /** Several titles in one line. */
  list(titles: ReadonlyArray<string>): string;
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

/** What is on one day: all that happens once, else the first of what repeats. */
export interface ColumnMark {
  readonly day: number;
  /** One event, or all a number stands for. */
  readonly events: ReadonlyArray<CalendarEventData>;
  readonly repeats: boolean;
  /** Its face's size, where trips leave less room than one takes. */
  readonly size?: number;
  /** What repeats on a day with something else, or on one whose row a shade's name took. */
  readonly aside?: CalendarEventData;
  /** How many places from the month's far edge trips take there. */
  readonly taken: number;
  readonly title?: ColumnTitle;
  /** What a press on it takes before it and after it, to be as wide as a finger needs. */
  readonly press?: { readonly before: number; readonly after: number };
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

/** The smallest face that still says whose something is. */
const LEAST_FACE = 10;

/** The fewest letters a cut title is worth. */
const LEAST_LETTERS = 3;

/** Whether a room shows enough of a title: all of it, or a few letters. */
function says(text: string, room: number, width: (text: string) => number): boolean {
  if (text === '') return false;
  return width(text) <= room || width(`${[...text].slice(0, LEAST_LETTERS).join('')}…`) <= room;
}

/** Narrower than any letter is, in pixels. */
const NARROWEST = 2;

/**
 * A title as far as it goes into a room, with an ellipsis. A line turned upright is cut here and not
 * by its style, since WebKit draws the style's ellipsis wrongly there.
 */
function cut(text: string, room: number, width: (text: string) => number): string {
  if (width(text) <= room) return text;
  // No letter is as narrow as half a pixel's worth of room, so the rest of a long title is never read.
  const signs = graphemes(text.slice(0, Math.max(1, Math.ceil(room / NARROWEST))));
  const shown = (count: number) => `${signs.slice(0, count).join('').trimEnd()}…`;
  let [fits, over] = [0, signs.length + 1];
  while (over - fits > 1) {
    const half = (fits + over) >> 1;
    if (width(shown(half)) <= room) fits = half;
    else over = half;
  }
  return shown(fits);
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
  const { width, row, date, stacked, mark, face, pitch, icon, scale } = sizes;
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
  const textOf = (events: ReadonlyArray<CalendarEventData>) => {
    const titles = events.flatMap(({ summary }) => (summary ? [summary] : []));
    return titles.length > 1 ? words.list(titles) : (titles[0] ?? '');
  };

  /** What a press on a mark takes besides it: what is free after it first, then of its date. */
  const pressOn = ({ day, events, title, aside, size = mark }: ColumnMark) => {
    const own = size + (title ? gap + Math.min(title.width, words.title(textOf(events))) : 0);
    const needs = FINGER - own;
    if (needs <= 0) return undefined;
    const after = Math.max(0, Math.min(needs, aside ? gap : endOf(day) - date - own));
    return { press: { before: needs - after, after } };
  };

  const placed = days.flatMap(({ once, repeats }, index): ColumnMark[] => {
    const events = once.length > 0 ? once : repeats.slice(0, 1);
    if (events.length === 0) return [];
    const day = index + 1;
    full.add(day);
    const isRepeat = once.length === 0;
    const whole = isRepeat ? icon : mark;
    // Trips may leave less than a face takes; what repeats besides gives way first, then its size.
    const room = endOf(day) - date;
    const size = Math.max(LEAST_FACE * scale, Math.min(whole, room));
    const aside = !isRepeat && size + gap + icon <= room ? repeats[0] : undefined;
    const text = textOf(events);
    const left = room - size - gap - (aside ? icon + gap : 0);
    return [
      {
        day,
        events,
        repeats: isRepeat,
        taken: taken[index],
        ...(size < whole && { size }),
        ...(aside && { aside }),
        ...(!isRepeat && says(text, left, words.title) && { title: { text, width: left } }),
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
    // Under a date of its own a row holds one line.
    for (let day = from; day < to && !stacked; day++) {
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
      // Once: another shade's name may have taken its row already.
      const at = placed.findIndex((each) => each.day === day && each.repeats && !each.aside);
      const room = roomOn(day) - icon - gap;
      if (at < 0 || !says(text, room, words.title)) continue;
      placed[at] = { ...placed[at], aside: placed[at].events[0] };
      return { tint, name: { text, width: room, day } };
    }
    return { tint };
  });

  // What repeats is named once a month and whole, on the first row it kept.
  const titles = titlesByEntry();
  const marks = placed.map((each): ColumnMark => {
    const {
      events: [event],
      day,
      repeats,
      aside,
      size = icon,
    } = each;
    if (!repeats) return { ...each, ...pressOn(each) };
    const text = event.summary ?? '';
    if (!repeats || aside || text === '' || titles(event).has(text)) return each;
    const room = endOf(day) - date - size - gap;
    if (words.name(text) > room) return each;
    titles(event).add(text);
    return { ...each, title: { text, width: room } };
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
