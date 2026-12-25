/**
 * What a day's lines hold in Agenda's Summary (backlog item 769): which of its snippets are drawn,
 * on which line, and how wide each title may be. Pure arithmetic over measured widths, in the
 * card's own pixels; `rendering/summary-controller.ts` measures and writes.
 *
 * A snippet is a fixed part, which is never cut (its stripe or ring, face and time), and a title.
 * A day's lines take as many snippets as they can hold, in the day's order. Among the ways to hold
 * that many, the one that cuts the fewest titles wins, then the one that takes the least off them.
 * On a line whose titles don't all fit, the longest are cut first, all to one width, and none below
 * its floor: a wider one where it shares the line, a narrower one where it has it to itself.
 */

import { GRAPHEMES } from './month-line-fit';
import { WORDS } from './title-words';

/** The narrowest a cut title gets, its "…" included, in its own text size: beside another snippet. */
export const TITLE_FLOOR_EM = 6;

/** The narrowest a cut title gets where it is alone on its line. */
export const TITLE_ALONE_EM = 3;

/** The most of the visible text a cut gives up to end after a whole word. */
export const WORD_CUT_SHARE = 1 / 3;

/** Rounding a measurement can carry. */
const SLACK = 0.01;

/** A snippet, as measured with nothing cut. */
export interface SnippetSize {
  /** Everything but its title. */
  readonly fixed: number;
  /** Its title, whole. */
  readonly title: number;
  /** The title's own text size. */
  readonly em: number;
}

/** What a day's snippets have to fit into. */
export interface DayRoom {
  /** How long a line is. */
  readonly line: number;
  /** Between two snippets, and before "+N". */
  readonly gap: number;
  /** "+N", as wide as it can get. */
  readonly more: number;
  /** The most lines, 0 for as many as it takes. */
  readonly lines: number;
  /** Whether the day holds something none of the snippets stands for, which "+N" counts. */
  readonly beyond: boolean;
  /** Whether "+N" stands outside the lines, beside the date. */
  readonly moreApart: boolean;
  /**
   * What marks the day, its overdue to-dos' count, 0 without one or where it stands outside the
   * lines. It stands before "+N", or ends the first line where no "+N" is on them, and is never cut
   * or left out: the snippets give way to it.
   */
  readonly mark: number;
  /**
   * Snippets that get a place before the others, the first of them the only one there is: what has
   * the focus, a birthday and the next appointment.
   */
  readonly keep: ReadonlyArray<number>;
  /**
   * Snippets that only take what room the others leave, and never cut one of them for it: what runs
   * for more than a week. A day of nothing else is theirs.
   */
  readonly last: ReadonlyArray<number>;
}

/** A snippet on a line, and what its title is cut to where it is cut. */
export interface PlacedSnippet {
  readonly item: number;
  readonly title?: number;
}

/** A day's lines. */
export interface DayPlan {
  /** What each line holds; none where not even one snippet fits. */
  readonly rows: ReadonlyArray<ReadonlyArray<PlacedSnippet>>;
  /** Whether "+N" needs a line of its own after them. */
  readonly moreAlone: boolean;
  /** Whether a snippet had no room for its floor, so the day is better laid with less in each. */
  readonly tight: boolean;
}

/** What a title that only takes room left over weighs, cut, against another's. */
const LEFTOVER = 1 / 1024;

/** A line's snippets, how many titles it cuts and how much it takes off them. */
interface Line {
  readonly row: ReadonlyArray<PlacedSnippet>;
  readonly cuts: number;
  readonly lost: number;
}

/** Lines, with the same of all of them. */
interface Lines {
  readonly rows: ReadonlyArray<ReadonlyArray<PlacedSnippet>>;
  readonly cuts: number;
  readonly lost: number;
  readonly moreAlone: boolean;
}

/**
 * Shares a line's room among its titles: every one whole where they fit, else the longest cut to one
 * width, none below its floor.
 *
 * @param titles - The titles' widths
 * @param floors - The least each may be cut to
 * @param room - What there is for all of them
 * @returns Each one's width, or null where even the floors don't fit
 */
export function shareTitles(
  titles: ReadonlyArray<number>,
  floors: ReadonlyArray<number>,
  room: number,
): number[] | null {
  const taken = (cap: number) =>
    titles.reduce((sum, title, at) => sum + Math.min(title, Math.max(cap, floors[at])), 0);
  if (taken(Infinity) <= room + SLACK) return [...titles];
  if (taken(0) > room + SLACK) return null;
  let low = 0;
  let high = Math.max(...titles);
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (taken(middle) > room) high = middle;
    else low = middle;
  }
  return titles.map((title, at) => Math.min(title, Math.max(low, floors[at])));
}

/** What the day's mark takes off the end of a line, the gap before it included. */
const markEnd = ({ mark, gap }: DayRoom) => (mark > 0 ? gap + mark : 0);

/** Lays some snippets on one line before what ends it, or says that they don't fit it. */
function layLine(
  sizes: ReadonlyArray<SnippetSize>,
  items: ReadonlyArray<number>,
  room: DayRoom,
  end: number,
  leftover: ReadonlySet<number>,
): Line | null {
  const parts = items.map((item) => sizes[item]);
  const left =
    room.line -
    (items.length - 1) * room.gap -
    end -
    parts.reduce((sum, { fixed }) => sum + fixed, 0);
  const floor = items.length > 1 ? TITLE_FLOOR_EM : TITLE_ALONE_EM;
  const titles = parts.map(({ title }) => title);
  // Beside another title, one that takes what is left over is the one cut, or not there at all.
  const gives = items.map((item) => leftover.has(item));
  const mixed = gives.includes(true) && gives.includes(false);
  const widths = shareTitles(
    titles,
    parts.map(({ em, title }, at) => (mixed && !gives[at] ? title : floor * em)),
    left,
  );
  if (!widths) return null;
  const row = items.map((item, at) =>
    widths[at] < titles[at] - SLACK ? { item, title: widths[at] } : { item },
  );
  return {
    row,
    cuts: row.reduce(
      (sum, { title }, at) => sum + (title === undefined ? 0 : gives[at] ? LEFTOVER : 1),
      0,
    ),
    lost: widths.reduce(
      (sum, width, at) => sum + (titles[at] - width) * (gives[at] ? LEFTOVER : 1),
      0,
    ),
  };
}

/**
 * The best way to lay a run of snippets on a number of lines, each line a stretch of the run.
 *
 * @param sizes - Every snippet's size
 * @param items - The run
 * @param room - What it has to fit into
 * @param counts - Whether "+N" follows it
 * @param leftover - The snippets that only take room left over
 * @returns The lines, or null where the run doesn't fit them
 */
function layRun(
  sizes: ReadonlyArray<SnippetSize>,
  items: ReadonlyArray<number>,
  room: DayRoom,
  counts: boolean,
  leftover: ReadonlySet<number>,
): Lines | null {
  const known = new Map<string, Lines | null>();
  const from = (start: number, line: number): Lines | null => {
    const key = `${start}/${line}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    let best: Lines | null = null;
    for (let end = items.length; end > start; end -= 1) {
      const last = end === items.length;
      if (!last && line + 1 >= room.lines) continue;
      const stretch = items.slice(start, end);
      const ends = counts
        ? last
          ? room.gap + room.more + markEnd(room)
          : 0
        : line === 0
          ? markEnd(room)
          : 0;
      let laid = layLine(sizes, stretch, room, ends, leftover);
      // Where "+N" can't share the last line, it may take one of its own within the limit.
      const moreAlone = !laid && last && counts && line + 1 < room.lines;
      if (moreAlone) laid = layLine(sizes, stretch, room, 0, leftover);
      if (!laid) continue;
      const rest = last ? { rows: [], cuts: 0, lost: 0, moreAlone } : from(end, line + 1);
      if (!rest) continue;
      const cuts = laid.cuts + rest.cuts;
      const lost = laid.lost + rest.lost;
      if (!best || cuts < best.cuts || (cuts === best.cuts && lost < best.lost - 0.5)) {
        best = { rows: [laid.row, ...rest.rows], cuts, lost, moreAlone: rest.moreAlone };
      }
    }
    known.set(key, best);
    return best;
  };
  return from(0, 0);
}

/** How many snippets the lines could hold at the very most, so the search starts near its answer. */
function mostShown(sizes: ReadonlyArray<SnippetSize>, room: DayRoom): number {
  const least = sizes
    .map(({ fixed, title, em }) => fixed + Math.min(title, TITLE_ALONE_EM * em))
    .sort((a, b) => a - b);
  let left = room.lines * (room.line + room.gap);
  let count = 0;
  for (const width of least) {
    left -= width + room.gap;
    if (left < -SLACK) break;
    count += 1;
  }
  return count;
}

/** `count` snippets of a day as they get a place, in the day's order. */
function chosenOf(total: number, count: number, { keep, last }: DayRoom): number[] {
  const rest = Array.from({ length: total }, (_, item) => item).filter(
    (item) => !last.includes(item),
  );
  return [...new Set([...keep, ...rest, ...last])].slice(0, count).sort((a, b) => a - b);
}

/**
 * Every snippet, on as many lines as it takes: only a title wider than a whole line is cut, and never
 * below its floor, whatever else its snippet holds.
 */
function layAll(sizes: ReadonlyArray<SnippetSize>, room: DayRoom): DayPlan {
  const rows: PlacedSnippet[][] = [];
  let used = 0;
  let tight = false;
  let line = room.line - markEnd(room);
  sizes.forEach(({ fixed, title, em }, item) => {
    const width = fixed + title;
    const row = rows[rows.length - 1];
    if (row && used + room.gap + width <= line + SLACK) {
      row.push({ item });
      used += room.gap + width;
      return;
    }
    if (row) line = room.line;
    const least = Math.min(title, TITLE_ALONE_EM * em);
    tight ||= fixed + least > line + SLACK;
    rows.push([width <= line + SLACK ? { item } : { item, title: Math.max(least, line - fixed) }]);
    used = Math.min(width, line);
  });
  return { rows, moreAlone: false, tight };
}

/**
 * What a day's lines hold.
 *
 * @param sizes - Its snippets, in the day's order
 * @param room - What they have to fit into
 * @returns The lines
 */
export function planDay(sizes: ReadonlyArray<SnippetSize>, room: DayRoom): DayPlan {
  if (sizes.length === 0) return { rows: [], moreAlone: false, tight: false };
  if (room.lines === 0) return layAll(sizes, room);
  const spare = room.last.filter((item) => !room.keep.includes(item));
  // On a day of nothing else they share it as any others do.
  const leftover = new Set(spare.length < sizes.length ? spare : []);
  const own = sizes.length - leftover.size;
  const lay = (count: number) => {
    const counts = !room.moreApart && (count < sizes.length || room.beyond);
    return layRun(sizes, chosenOf(sizes.length, count, room), room, counts, leftover);
  };
  let shown = Math.min(own, mostShown(sizes, room));
  let laid = shown > 0 ? lay(shown) : null;
  while (!laid && shown > 1) laid = lay((shown -= 1));
  if (!laid) return { rows: [], moreAlone: false, tight: true };
  for (let count = sizes.length; shown === own && count > own; count -= 1) {
    const more = lay(count);
    if (more && more.lost < laid.lost + 1) {
      laid = more;
      break;
    }
  }
  return { rows: laid.rows, moreAlone: laid.moreAlone, tight: false };
}

//-----------------------------------------------------------------------------
// WHERE A CUT ENDS
//-----------------------------------------------------------------------------

/** Where each of a text's words ends: as its language splits it, or at its spaces without that. */
function wordEnds(text: string): number[] {
  if (WORDS) {
    return [...WORDS.segment(text)].flatMap(({ index, segment, isWordLike }) =>
      isWordLike ? [index + segment.length] : [],
    );
  }
  return [...text.matchAll(/[^\s\p{P}]+/gu)].map((match) => match.index + match[0].length);
}

/** Where each of a text's characters ends, as a reader counts them. */
function characterEnds(text: string): number[] {
  const starts = GRAPHEMES
    ? [...GRAPHEMES.segment(text)].map(({ index }) => index)
    : [...text].reduce<number[]>((all, _, at, characters) => {
        all.push(at === 0 ? 0 : all[at - 1] + characters[at - 1].length);
        return all;
      }, []);
  return [...starts.slice(1), text.length];
}

/** A title to cut. */
export interface TitleCut {
  readonly text: string;
  /** What the line leaves it. */
  readonly width: number;
  /** The least it may be cut to. */
  readonly floor: number;
  /** How wide "…" is. */
  readonly ellipsis: number;
  /** How wide the text's start is, up to an offset. */
  readonly measure: (end: number) => number;
}

/**
 * How wide to make a cut title, so that its "…" follows a whole word where that keeps it above its
 * floor and gives up no more than a third of what would show. The browser draws the cut; a title
 * whose last word would cost more is left to end inside it, which the browser does between two
 * characters.
 *
 * @param title - The title
 * @returns Its width, never more than the line leaves it
 */
export function cutWidth({ text, width, floor, ellipsis, measure }: TitleCut): number {
  const characters = characterEnds(text);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(characters[middle - 1]) + ellipsis <= width) low = middle;
    else high = middle - 1;
  }
  if (low === 0) return width;
  const visible = text.slice(0, characters[low - 1]);
  const word = wordEnds(text)
    .filter((end) => end <= visible.trimEnd().length)
    .pop();
  if (word === undefined) return width;
  const kept = measure(word);
  // Where the line would end it after that word anyway, all this takes is the room left over.
  const ends = word === visible.trimEnd().length;
  if (!ends && (kept + ellipsis < floor || kept < measure(visible.length) * (1 - WORD_CUT_SHARE))) {
    return width;
  }
  return Math.min(width, Math.ceil(kept + ellipsis) + 1);
}
