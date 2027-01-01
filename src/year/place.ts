/**
 * Where a month's events stand in the Planner: in which row a trip runs and where its title goes,
 * what a day's mark has room to say, and how small what repeats is drawn. All of it from numbers and
 * measured words, nothing from the page, so a year is placed before it is drawn.
 *
 * Positions are pixels from the start of the 1st, in reading direction.
 */

import type { MonthPlan, YearRun, YearTint } from './plan';
import type { CalendarEventData, EntityConfig } from '../config/types';
import { entryOf } from '../utils/events';

/** Where what repeats has its icon: beside the weekday, on a line under it, or on the marks' line. */
export type IconsAt = 'beside' | 'below' | 'line';

/** The sizes a year is placed with, in pixels. */
export interface PlaceSizes {
  /** A day's width. */
  readonly day: number;
  /** The text's size over the card's own. */
  readonly scale: number;
  /** A mark's face and a bar's, neither wider than the day, as they are drawn. */
  readonly face: number;
  readonly barFace: number;
  /** A repeat's icon. */
  readonly icon: number;
  readonly icons: IconsAt;
}

/** What placing asks of the words. */
export interface PlaceWords {
  /** How wide a title is, and the smaller name of what repeats. */
  title(text: string): number;
  name(text: string): number;
  /** How wide the weekday of a day is, 0 for Sunday. */
  weekday(weekday: number): number;
  /** How many faces an event has. */
  faces(event: CalendarEventData): number;
  /** What a pill of so many events says where it has room. */
  more(count: number): string;
  /** Several titles in one line. */
  list(titles: ReadonlyArray<string>): string;
}

/** A title in a bar or beside a mark. */
export interface PlacedTitle {
  readonly text: string;
  /** The room it may take. */
  readonly width: number;
}

/**
 * How many days a bar runs on past its title for that to go along in it. A browser lays out each title
 * that does on its own in every frame of a scroll, and most bars end soon after theirs. In Safari that
 * goes for a scroll of the page too: 274 such titles in a year halved its frames.
 */
export const RUNS_ON = 3;

/** A title in a bar. */
export interface InnerTitle extends PlacedTitle {
  /** How far the bar runs on past it; less than nothing where it is cut. */
  readonly past: number;
}

/** An event over several days. */
export interface PlacedBar {
  readonly run: YearRun;
  readonly row: number;
  readonly x: number;
  readonly width: number;
  /** Its title, where that says something in it. */
  readonly inside?: InnerTitle;
  /** Whether it has room to say that it goes on. */
  readonly arrows: boolean;
  /** How many of its faces are drawn, none where its title needs their room, and what is beside them. */
  readonly faces: number;
  readonly pad: number;
}

/** What a month has no row for, over a run of its days. */
export interface PlacedPill {
  readonly from: number;
  readonly to: number;
  readonly events: ReadonlyArray<CalendarEventData>;
  readonly x: number;
  readonly width: number;
  /** Whether it has room for its words rather than the number alone. */
  readonly words: boolean;
  /** Whether a dot for each of its calendars fits beside that. */
  readonly dots: boolean;
}

/** What happens once on a day, with its title where that has room, or how many things do. */
export interface PlacedMark {
  readonly day: number;
  /** One event, or all a number stands for. */
  readonly events: ReadonlyArray<CalendarEventData>;
  readonly x: number;
  /** What it takes from there, its title included. */
  readonly width: number;
  /** How many of its faces are drawn. */
  readonly faces: number;
  readonly title?: PlacedTitle;
}

/** What repeats, on one day. */
export interface PlacedIcons {
  readonly day: number;
  /** As many as the day has room for. */
  readonly events: ReadonlyArray<CalendarEventData>;
  readonly size: number;
  /** From one icon's start to the next one's. */
  readonly step: number;
  /** How far from the weekday beside it: what the day has over, up to 3 px at the usual size. */
  readonly gap?: number;
  /**
   * Where it stands on the marks' line, `icons: 'line'`; nowhere on it on a day with a mark, where
   * it takes the weekday's place.
   */
  readonly x?: number;
}

/** The name of what repeats, once a month. */
export interface PlacedName {
  readonly day: number;
  readonly event: CalendarEventData;
  readonly text: string;
  readonly x: number;
}

/** The name of days that a calendar shades. */
export interface PlacedTintName extends PlacedTitle {
  /** The row of bars it stands in, or undefined on the marks' line. */
  readonly row?: number;
  readonly x: number;
  /** How many of its event's faces are drawn. */
  readonly faces: number;
  /** What it takes from its start, faces and title. */
  readonly takes: number;
}

/** Days that a calendar shades, with their name where that has room. */
export interface PlacedTint {
  readonly tint: YearTint;
  readonly name?: PlacedTintName;
}

/** A month, placed. */
export interface PlacedMonth {
  readonly tints: ReadonlyArray<PlacedTint>;
  readonly bars: ReadonlyArray<PlacedBar>;
  readonly pills: ReadonlyArray<PlacedPill>;
  readonly marks: ReadonlyArray<PlacedMark>;
  readonly icons: ReadonlyArray<PlacedIcons>;
  readonly names: ReadonlyArray<PlacedName>;
}

/** Around a bar's face and its title, and between a title and what is before it. */
const BAR_PAD = 4;
const GAP = 5;

/** What the name of shaded days keeps from what is before it, so it is no bar's title. */
const TINT_GAP = 8;

/** What a bar that goes on takes for its arrow, with the room beside it. */
const ARROW = 11;

/** How much of a face the next one leaves in sight, where an event is several people's. */
const FACE_STEP = 0.77;

/** The least the cut name of shaded days is left with, and a title beside a mark; a whole one may be shorter. */
const LEAST_SHADE = 48;
const LEAST_BESIDE = 30;

/** The most faces drawn at once. */
const MOST_FACES = 3;

/** What a pill's dots take, four with the room between them. */
const DOTS_WIDTH = 40;

/** What a pill keeps on either side of its number at the least. */
const PILL_PAD = 2;

/** A pill where its days leave it less. */
const PILL = 24;

const facesWidth = (count: number, size: number) => size * (1 + (count - 1) * FACE_STEP);

/**
 * How many rows a month's events over several days need, one at least.
 *
 * @param runs - The month's runs
 * @returns The rows
 */
export function rowsOf(runs: ReadonlyArray<YearRun>): number {
  return Math.max(1, stack(runs, Infinity).length);
}

/** Runs in as few rows as they need, each in the first with room; what has none is in the last. */
export function stack(runs: ReadonlyArray<YearRun>, most: number): YearRun[][] {
  const rows: YearRun[][] = [];
  for (const run of runs) {
    const free = rows.findIndex((row) => row[row.length - 1].to < run.from);
    if (free >= 0) rows[free].push(run);
    else if (rows.length < most) rows.push([run]);
    else rows[most - 1].push(run);
  }
  return rows;
}

/** Runs that share days with one another, each group with the days it covers. */
export function groups(
  runs: ReadonlyArray<YearRun>,
): { from: number; to: number; runs: YearRun[] }[] {
  const out: { from: number; to: number; runs: YearRun[] }[] = [];
  for (const run of [...runs].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && run.from <= last.to) {
      last.to = Math.max(last.to, run.to);
      last.runs.push(run);
    } else out.push({ from: run.from, to: run.to, runs: [run] });
  }
  return out;
}

/** How many letters of a title say what it is about, and how many are still better than none. */
export const SAYS = 7;
export const HINTS = 4;

/** What a title's first word begins with: an emoji before it is no word, however many signs it has. */
const LETTER = /[\p{L}\p{N}]/u;

/**
 * The start of a title, as it is drawn cut: its first word, or so many letters of a longer one, with
 * what stands before it.
 *
 * @param title - The title
 * @param letters - How many letters
 * @returns The start; all of a title without a letter
 */
export function start(title: string, letters: number): string {
  const at = title.search(LETTER);
  if (at < 0) return title;
  const [word] = title.slice(at).split(' ', 1);
  const cut = title.slice(0, at) + [...word].slice(0, letters).join('');
  return cut === title ? title : `${cut}…`;
}

/**
 * Places a month.
 *
 * @param plan - What it holds (`planYear`)
 * @param most - The most rows it may take, 0 for as many as it needs
 * @param sizes - The sizes it is drawn in
 * @param words - What its words measure
 * @returns Where everything stands
 */
export function placeMonth(
  plan: MonthPlan,
  most: number,
  sizes: PlaceSizes,
  words: PlaceWords,
): PlacedMonth {
  const { rows, ...runs } = placeRuns(plan, most, sizes, words);
  const { taken, ...days } = placeMarks(plan, sizes, words);
  const tints = placeTints(plan, rows, taken, sizes, words);
  return { ...runs, ...days, tints, names: placeNames(plan, taken, sizes, words) };
}

/**
 * Where the names of shaded days stand: on the first of them, on the lowest row of bars with room
 * there, so that they are near the line at the foot, else on the marks' line. A name longer than its
 * days begins in them and runs on, as a mark's does, where nothing is in its way; else it is cut. Only
 * where the first day has no room for any of it does it begin on a later one. The shortest range
 * chooses first, since it has the fewest places.
 */
function placeTints(
  { tints }: MonthPlan,
  rows: Taken[][],
  marks: Taken[],
  { day, scale, barFace }: PlaceSizes,
  words: PlaceWords,
): PlacedTint[] {
  const end = day * 31;
  const gap = TINT_GAP * scale;
  const lines = [
    ...rows.map((taken, row) => ({ taken, row })).reverse(),
    { taken: marks },
  ] as const;
  /** The free stretches of a line that begin between two points. */
  const stretches = (taken: ReadonlyArray<Taken>, from: number, to: number, until: number) => {
    const out: Taken[] = [];
    let at = from;
    for (const [a, b] of [...taken].sort((one, other) => one[0] - other[0])) {
      if (b + gap <= at) continue;
      if (a - gap > at && at < to) out.push([at, Math.min(until, a - gap)]);
      at = Math.max(at, b + gap);
    }
    if (at < Math.min(to, until)) out.push([at, until]);
    return out;
  };

  const placed = new Map<YearTint, PlacedTint>();
  for (const tint of [...tints].sort((a, b) => a.to - a.from - (b.to - b.from))) {
    const x = (tint.from - 1) * day;
    const width = tint.to * day - x;
    const first = x + day;
    const text = tint.event.summary ?? '';
    const from = x + BAR_PAD * scale;
    const faces = Math.min(MOST_FACES, words.faces(tint.event));
    const besideTitle = (count: number) => facesWidth(count, barFace) + GAP * scale;
    const whole = besideTitle(faces) + words.title(text);
    const least = besideTitle(1) + Math.min(words.title(text), LEAST_SHADE * scale);
    const find = (needs: number, until: number, to = x + width): PlacedTintName | undefined => {
      const drawn = needs === least ? 1 : faces;
      const face = besideTitle(drawn);
      for (const line of lines) {
        const room = stretches(line.taken, from, to, until).find(([a, b]) => b - a >= needs);
        if (!room) continue;
        const takes = Math.min(whole, room[1] - room[0]);
        line.taken.push([room[0], room[0] + takes]);
        return {
          ...('row' in line && { row: line.row }),
          x: room[0],
          width: room[1] - room[0] - face,
          text,
          faces: drawn,
          takes,
        };
      }
      return undefined;
    };
    const name =
      text === ''
        ? undefined
        : (find(whole, x + width, first) ??
          find(whole, end, first) ??
          find(least, end, first) ??
          find(whole, x + width) ??
          find(whole, end) ??
          find(least, end));
    placed.set(tint, { tint, ...(name && { name }) });
  }
  return tints.map((tint) => placed.get(tint)!);
}

function placeRuns(
  { runs }: MonthPlan,
  most: number,
  { day, scale, barFace }: PlaceSizes,
  words: PlaceWords,
): Pick<PlacedMonth, 'bars' | 'pills'> & { rows: Taken[][] } {
  const end = day * 31;
  const cap = most > 0 ? Math.max(2, most) : Infinity;
  const rows = stack(runs, cap);
  const pills: PlacedPill[] = [];
  const last = rows[cap - 1];
  if (last) {
    // Its last row holds what fits it, and "+N" over the days that would hold two or more.
    rows[cap - 1] = groups(last).flatMap((group) => {
      if (group.runs.length === 1) return group.runs;
      // Its number is never cut, whatever its days leave it.
      const least = words.name(`+${group.runs.length}`) + 2 * PILL_PAD * scale;
      const width = Math.max(PILL * scale, least, (group.to - group.from + 1) * day - 2);
      const middle = ((group.from - 1 + group.to) / 2) * day;
      pills.push({
        from: group.from,
        to: group.to,
        events: group.runs.map(({ event }) => event),
        x: Math.min(Math.max(0, middle - width / 2), end - width),
        width,
        ...pillSays(group.runs.length, width - 2 * BAR_PAD * scale, scale, words),
      });
      return [];
    });
  }

  const bars = rows.flatMap((row, at) =>
    row.map((run): PlacedBar => {
      const x = (run.from - 1) * day + (run.before ? 0 : 1);
      const width = run.to * day - (run.after ? 0 : 1) - x;
      const text = run.event.summary ?? '';
      const needs = words.title(text);
      const arrows = [run.before, run.after].filter(Boolean).length * ARROW * scale;
      const all = Math.min(MOST_FACES, words.faces(run.event));
      /** The bar with so many of its faces, and what they leave a title in it. */
      const withFaces = (faces: number) => {
        const face = faces > 0 ? facesWidth(faces, barFace) : 0;
        const pad = Math.max(0, Math.min(BAR_PAD * scale, (width - face) / 2));
        const bare = width - face - 2 * pad;
        const hasArrows = arrows > 0 && bare >= arrows;
        const room = bare - (hasArrows ? arrows : 0) - (faces > 0 ? GAP * scale : 0);
        return { drawn: { run, row: at, x, width, faces, pad, arrows: hasArrows }, room };
      };
      // By the bar alone, never by what stands beside it, so an event looks the same wherever it is:
      // its title is in it as soon as it says something there, and its faces give way to that.
      const least = (signs: number) => Math.min(needs, words.title(start(text, signs)));
      const ways = text === '' ? [] : [...new Set([all, 1, 0])].map(withFaces);
      const inside =
        ways.find(({ room }) => room >= least(SAYS)) ??
        ways.slice(-1).find(({ room }) => room >= least(HINTS));
      if (inside) {
        const { drawn, room } = inside;
        return { ...drawn, inside: { text, width: room, past: room - needs } };
      }
      return withFaces(facesWidth(all, barFace) + 2 * BAR_PAD * scale <= width ? all : 1).drawn;
    }),
  );
  // What each row holds.
  const taken = Array.from({ length: Math.max(1, rows.length) }, (_, row): Taken[] => [
    ...bars.filter((bar) => bar.row === row).map(({ x, width }): Taken => [x, x + width]),
    ...(row === cap - 1 ? pills.map(({ x, width }): Taken => [x, x + width]) : []),
  ]);
  return { bars, pills, rows: taken };
}

/** What a pill has room for: its words, and dots of four calendars at the most. */
function pillSays(count: number, room: number, scale: number, words: PlaceWords) {
  const full = words.name(words.more(count));
  const says = full <= room ? full : words.name(`+${count}`);
  return { words: full <= room, dots: says + DOTS_WIDTH * scale <= room };
}

/** How far what repeats stands from the weekday it is beside, where the day has the room. */
const FROM_WEEKDAY = 3;

/** A stretch of the marks' line that is taken. */
type Taken = [from: number, to: number];

function placeMarks(
  { days, month }: MonthPlan,
  { day, scale, face, icon, icons: at }: PlaceSizes,
  words: PlaceWords,
): Pick<PlacedMonth, 'marks' | 'icons'> & { taken: Taken[] } {
  const end = day * 31;
  const middle = (date: number) => (date - 0.5) * day;
  const gap = GAP * scale;
  const taken: Taken[] = [];

  // The icon of what repeats comes first, and a title ends before it.
  const lined = new Set<number>();
  if (at === 'line') {
    days.forEach(({ once, repeats }, index) => {
      if (repeats.length > 0 && once.length === 0) lined.add(index);
    });
  }
  const nextIcon = (index: number) => {
    const next = [...lined].find((each) => each > index);
    return next === undefined ? end : middle(next + 1) - icon / 2 - gap;
  };

  const held = days.flatMap(({ once }, index) => (once.length > 0 ? [{ once, index }] : []));
  const marks = held.map(({ once: events, index }, position): PlacedMark => {
    const [event] = events;
    const several = events.length > 1;
    const x = middle(index + 1) - face / 2;
    const next = held[position + 1];
    const stop = Math.min(next ? middle(next.index + 1) - face / 2 - gap : end, nextIcon(index));
    // Faces side by side only where they stay clear of the next day's.
    const faces = several ? 1 : Math.min(MOST_FACES, words.faces(event));
    const drawn = x + facesWidth(faces, face) <= stop ? faces : 1;
    const titleAt = x + facesWidth(drawn, face) + gap;
    const titles = events.flatMap(({ summary }) => (summary ? [summary] : []));
    const text = several ? words.list(titles) : (titles[0] ?? '');
    const needs = words.title(text);
    const room = stop - titleAt;
    const fits = text !== '' && room >= Math.min(needs, LEAST_BESIDE * scale);
    const until = fits ? titleAt + Math.min(room, needs) : titleAt - gap;
    taken.push([x - gap, until + gap]);
    return {
      day: index + 1,
      events,
      x,
      width: until - x,
      faces: drawn,
      ...(fits && { title: { text, width: room } }),
    };
  });

  const icons = days.flatMap(({ repeats }, index): PlacedIcons[] => {
    if (repeats.length === 0) return [];
    const x = middle(index + 1) - icon / 2;
    if (at === 'line') {
      const one = { day: index + 1, events: repeats.slice(0, 1), size: icon, step: icon };
      if (!lined.has(index)) return [one];
      taken.push([x, x + icon]);
      return [{ ...one, x }];
    }
    const room = day - (at === 'beside' ? words.weekday((month.startsOn + index) % 7) : 0);
    const fits = fitIcons(repeats, room, icon);
    const over = room - fits.size - (fits.events.length - 1) * fits.step;
    return [
      {
        day: index + 1,
        ...fits,
        ...(at === 'beside' && { gap: Math.max(1, Math.min(FROM_WEEKDAY * scale, over)) }),
      },
    ];
  });

  return { marks, icons, taken };
}

/**
 * The titles said so far, by the calendar's entry they come from, as what repeats was counted: a rule
 * may give one of them another icon.
 */
export function titlesByEntry(): (event: CalendarEventData) => Set<string> {
  const said = new Map<EntityConfig | string, Set<string>>();
  return ({ _matchedConfig, _entityId = '' }) => {
    const from = _matchedConfig ? entryOf(_matchedConfig) : _entityId;
    const titles = said.get(from) ?? new Set();
    said.set(from, titles);
    return titles;
  };
}

/** The names of what repeats, each once a month, where nothing else wants the room. */
function placeNames(
  { days }: MonthPlan,
  taken: Taken[],
  { day, scale, icon, icons: at }: PlaceSizes,
  words: PlaceWords,
): PlacedName[] {
  const end = day * 31;
  const middle = (date: number) => (date - 0.5) * day;
  const gap = GAP * scale;
  const free = (from: number, to: number) =>
    from >= 0 && to <= end && !taken.some(([a, b]) => from < b && to > a);
  const names: PlacedName[] = [];
  const titles = titlesByEntry();
  days.forEach(({ repeats }, index) => {
    for (const event of repeats) {
      const text = event.summary ?? '';
      const said = titles(event);
      if (text === '' || said.has(text)) continue;
      const own = at === 'line' ? icon + gap / 2 : 0;
      const x = middle(index + 1) - icon / 2 + own;
      const width = words.name(text);
      if (!free(x, x + width)) continue;
      said.add(text);
      taken.push([x - gap, x + width + gap]);
      names.push({ day: index + 1, event, text, x });
    }
  });
  return names;
}

/** As many icons as a day has room for, side by side, else over one another, one at least. */
function fitIcons(
  events: ReadonlyArray<CalendarEventData>,
  room: number,
  icon: number,
): Omit<PlacedIcons, 'day' | 'x'> {
  const ways = [
    { size: icon, step: icon },
    { size: icon, step: icon * 0.6 },
    { size: icon * 0.86, step: icon * 0.43 },
  ];
  for (let count = events.length; count > 1; count--) {
    const way = ways.find(({ size, step }) => size + (count - 1) * step <= room);
    if (way) return { events: events.slice(0, count), ...way };
  }
  return { events: events.slice(0, 1), size: icon, step: icon };
}
