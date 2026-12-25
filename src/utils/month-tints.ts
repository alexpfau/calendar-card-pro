/**
 * Days a calendar tints (`day_tint`, backlog item 781): in Month, an all-day event of such a
 * calendar shades the days it covers instead of taking a line in them. A wash alone would be a
 * color nobody can name, so each range also draws a line at its weeks' foot and its name on it.
 *
 * Pure, as `month-layout.ts` is: which events tint, how a week's ranges stand, and where a week has
 * room for their names. A name never costs an event or a to-do its line.
 */

import * as Dates from './dates';
import * as Grid from './grid';
import type { MonthItem, MonthWeekLayout } from './month-layout';
import type * as Types from '../config/types';

/** The most lines a week draws one above the other, where ranges overlap. */
export const TINT_LINES = 2;

/**
 * The most washes a day draws one over the other. Each moves the ground a name and a line are read
 * on further from the card's, and these hold their contrast over three.
 */
export const TINT_WASHES = 3;

/** How many days a name reads well on; more of them make no place better. */
const NAME_DAYS = 2;

/** Days of a range on which it has one place among the ranges sharing them. */
export interface TintStretch {
  /** Its first and last day, counted as the range's own are. */
  readonly from: number;
  readonly to: number;
  /**
   * Which wash and which line at the foot is its own there, from 0; past {@link TINT_WASHES} it
   * draws no wash and past {@link TINT_LINES} no line.
   */
  readonly place: number;
  /** How many ranges share these days, itself among them. */
  readonly count: number;
}

/**
 * Where each of some ranges stands on each of its days. A range keeps to the first place free from
 * where it began, and moves up as one before it ends: what several short ranges leave no place on the
 * day they meet has one again on the days after.
 *
 * @param ranges - Their first and last days
 * @returns For each range its stretches, first day first
 */
export function tintStretches(
  ranges: ReadonlyArray<{ readonly from: number; readonly to: number }>,
): TintStretch[][] {
  const order = ranges.map((_, at) => at).sort((a, b) => ranges[a].from - ranges[b].from || a - b);
  return ranges.map(({ from, to }, at) => {
    const out: Array<{ from: number; to: number; place: number; count: number }> = [];
    for (let day = from; day <= to; day++) {
      const there = order.filter((each) => ranges[each].from <= day && day <= ranges[each].to);
      const [place, count] = [there.indexOf(at), there.length];
      const last = out[out.length - 1];
      if (last?.place === place && last.count === count) last.to = day;
      else out.push({ from: day, to: day, place, count });
    }
    return out;
  });
}

/** A tinted range as one week draws it. */
export interface MonthTint {
  /** The event, as a bar of it would be drawn. */
  readonly event: Types.CalendarEventData;
  readonly placement: Grid.BannerPlacement;
  /** Its days, cut where the place it has among those sharing them changes. */
  readonly stretches: ReadonlyArray<TintStretch>;
  /** Whether another range tints one of its days too. */
  readonly shared: boolean;
}

/** Where a range's name stands: on a line under the dates, or beside the date of one of its days. */
export type TintName =
  | {
      readonly on: 'line';
      readonly line: number;
      /** How many lines it takes from there: more than one in larger text. */
      readonly lines: number;
      readonly column: number;
      readonly span: number;
    }
  | { readonly on: 'date'; readonly column: number };

/**
 * Whether the card has a calendar that tints its days.
 *
 * @param config - Card configuration
 * @returns True where one does
 */
export function tintsDays(config: Types.Config): boolean {
  return config.entities.some((entry) => typeof entry !== 'string' && entry.day_tint === true);
}

/**
 * Whether an event shades its days: an all-day one of a calendar that says so. A timed event never
 * does, however long: its first and last day are not whole ones.
 *
 * @param event - One of a day's events
 * @returns True where it does
 */
export function isTint(event: Types.CalendarEventData): boolean {
  return (
    event._matchedConfig?.day_tint === true &&
    !event._isEmptyDay &&
    !event.start.dateTime &&
    !event._splitFromTimedEvent
  );
}

/** Gives ranges their places on their days. */
function withPlaces(runs: ReadonlyArray<Grid.BannerRun>): MonthTint[] {
  const all = tintStretches(
    runs.map(({ placement: { columnIndex, span } }) => ({
      from: columnIndex,
      to: columnIndex + span - 1,
    })),
  );
  return runs.map(({ event, placement }, index) => ({
    event,
    placement,
    stretches: all[index],
    shared: all[index].some(({ count }) => count > 1),
  }));
}

/**
 * A wide month week's ranges, joined over its days as its bars are.
 *
 * @param days - Each day's events, as grouping hands them over
 * @param starts - Local midnights of the same days
 * @param order - The order bars take their lines in (`compareBars`)
 * @returns The ranges
 */
export function weekTints(
  days: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>,
  starts: readonly Date[],
  order: (a: Grid.BannerRun, b: Grid.BannerRun) => number,
): MonthTint[] {
  return withPlaces(
    Grid.resolveBannerRuns(
      days.map((events) => events.filter(isTint)),
      starts,
    ).sort(order),
  );
}

/**
 * A narrow month week's ranges, from the days as the Day List lists them, which split an event into
 * its days: the same event on touching days is one range, while the same calendars hold it.
 *
 * @param days - Each day's events, as the day model lists them
 * @param starts - Local midnights of the same days
 * @returns The ranges
 */
export function narrowTints(
  days: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>,
  starts: readonly Date[],
): MonthTint[] {
  const runs: Array<{ event: Types.CalendarEventData; from: number; to: number }> = [];
  days.forEach((events, column) => {
    for (const event of events.filter(isTint)) {
      const open = runs.find(
        (run) =>
          run.to === column - 1 &&
          run.event._entityId === event._entityId &&
          run.event._source === event._source &&
          Grid.contributorsOf(run.event) === Grid.contributorsOf(event),
      );
      if (open) open.to = column;
      else runs.push({ event, from: column, to: column });
    }
  });
  return withPlaces(
    runs.map(({ event, from, to }) => {
      const first = event._sourceStart?.date ?? event.start.date ?? '';
      const end = event._sourceEnd?.date ?? event.end.date ?? '';
      return {
        event,
        placement: {
          columnIndex: from,
          span: to - from + 1,
          continuesBefore: first < Dates.getLocalDateKey(starts[from]),
          // An all-day event ends on the day after its last.
          continuesAfter: end > Dates.getLocalDateKey(Dates.addDays(starts[to], 1)),
        },
      };
    }),
  );
}

/** What a week knows of its days when a name looks for room. */
export interface TintRoom {
  /** Lines that fit under a date. */
  readonly capacity: number;
  /** The lines each day's to-dos hold, by column. */
  readonly todos: ReadonlyArray<ReadonlySet<number>>;
  /** How many lines each range's name takes in its calendar's text size. */
  readonly linesOf: (tint: MonthTint) => number;
  /** How many lines high a name beside a date may be: what the date's row holds. */
  readonly dateLines: number;
  /** Whether the start of each day's date line is free, by column. */
  readonly dateFree: readonly boolean[];
}

/**
 * Where a week's ranges write their names, each inside its own days: on the lowest line with two
 * free days beside each other, so it stands on its line at the week's foot; else on the lowest with
 * one; else beside a date. Null where all of that is taken. A day's events and to-dos are placed
 * first, and a name takes only what they leave, whole: one in larger text needs as many lines beside
 * each other as it is tall. The shortest range chooses first, as it has the
 * fewest places: a holiday inside a break keeps the foot of its day.
 *
 * @param tints - The week's ranges
 * @param layout - The week's events, laid out
 * @param room - The rest of what its days hold
 * @returns One place per range, in their order
 */
export function tintNames(
  tints: ReadonlyArray<MonthTint>,
  layout: MonthWeekLayout,
  { capacity, todos, linesOf, dateLines, dateFree }: TintRoom,
): Array<TintName | null> {
  const free = layout.days.map((day, column) => {
    const lines = new Set(Array.from({ length: capacity - (day.more ? 1 : 0) }, (_, line) => line));
    for (const { item, line, lines: tall, visible } of layout.placements) {
      if (!visible || !covers(item, column)) continue;
      for (let at = line; at < line + tall; at++) lines.delete(at);
    }
    for (const track of todos[column]) lines.delete(track);
    return lines;
  });
  const dates = [...dateFree];

  const nameOf = (tint: MonthTint): TintName | null => {
    const { columnIndex: from, span } = tint.placement;
    const tall = linesOf(tint);
    const isFree = (line: number, column: number) =>
      Array.from({ length: tall }, (_, index) => line + index).every((at) => free[column].has(at));
    const columns = Array.from({ length: span }, (_, index) => from + index);
    let best: { line: number; column: number; span: number } | undefined;
    for (let line = capacity - tall; line >= 0; line--) {
      let run = 0;
      for (const column of columns) {
        run = isFree(line, column) ? run + 1 : 0;
        // The first stretch of the lowest line wins, and grows as far as it goes.
        const grows = best?.line === line && best.column === column - run + 1;
        if (
          run > 0 &&
          (!best || grows || Math.min(run, NAME_DAYS) > Math.min(best.span, NAME_DAYS))
        )
          best = { line, column: column - run + 1, span: run };
      }
    }
    if (best) {
      for (let column = best.column; column < best.column + best.span; column++) {
        for (let at = best.line; at < best.line + tall; at++) free[column].delete(at);
      }
      return { on: 'line', lines: tall, ...best };
    }
    if (tall > dateLines) return null;
    const column = columns.find((each) => dates[each]);
    if (column === undefined) return null;
    dates[column] = false;
    return { on: 'date', column };
  };
  const names = new Map(
    [...tints]
      .sort((a, b) => a.placement.span - b.placement.span)
      .map((tint) => [tint, nameOf(tint)] as const),
  );
  return tints.map((tint) => names.get(tint) ?? null);
}

const covers = ({ placement: { columnIndex, span } }: MonthItem, column: number): boolean =>
  column >= columnIndex && column < columnIndex + span;
