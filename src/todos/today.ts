/**
 * Today in sections (backlog item 546): Overdue, Any Time, then Morning, Afternoon and Tonight,
 * and the time each period's add row starts a to-do at. Pure: the moment comes in, so the DST
 * projects test it in every zone.
 *
 * The periods are the wall clock's: Morning before 12:00, Afternoon from 12:00, Tonight from 17:00,
 * read from a due's local hour, so a day with a clock change keeps them. Overdue holds earlier
 * days alone: a to-do timed earlier today stays in its period, overdue there by `due.ts`, and
 * moves to Overdue at midnight with the rest of the day.
 */

import { type Kept, type Model, type RowModel, todayRows } from './model';

/**
 * The overdue rows Today's Overdue starts folded to while today holds to-dos of its own (backlog
 * item 595), so the day's own sections reach the first screen.
 */
export const OVERDUE_ROWS = 3;

/** A part of today. */
export type Period = 'morning' | 'afternoon' | 'tonight';

/**
 * The periods in order: the hour each starts, and the hour its add row starts a to-do at while
 * that is still ahead.
 */
export const PERIODS: ReadonlyArray<{
  readonly id: Period;
  readonly from: number;
  readonly anchor: number;
}> = [
  { id: 'morning', from: 0, anchor: 9 },
  { id: 'afternoon', from: 12, anchor: 12 },
  { id: 'tonight', from: 17, anchor: 17 },
];

/** Today's open rows by section, each in Today's order. */
export interface TodaySections {
  /** Due on an earlier day, oldest first. */
  readonly overdue: RowModel[];
  /** Due today with no time. */
  readonly anyTime: RowModel[];
  readonly morning: RowModel[];
  readonly afternoon: RowModel[];
  readonly tonight: RowModel[];
}

/**
 * A local hour on the day of a moment, as the wall clock reads it: hour 24 is the next day's first
 * moment, and an hour a clock change skips resolves forward, as JavaScript does.
 *
 * @param now - The moment
 * @param hour - The hour, 0 to 24
 * @returns Its moment
 */
const hourOn = (now: number, hour: number) => {
  const day = new Date(now);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).getTime();
};

/**
 * The period a moment falls in, by its local hour.
 *
 * @param at - The moment
 * @returns Its period
 */
export function periodOf(at: number): Period {
  const hour = new Date(at).getHours();
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'tonight';
}

/**
 * When a period ends on the day of a moment: 12:00, 17:00, or the next day's first moment.
 *
 * @param period - The period
 * @param now - The moment
 * @returns Its end
 */
export function periodEnd(period: Period, now: number): number {
  return hourOn(now, period === 'morning' ? 12 : period === 'afternoon' ? 17 : 24);
}

/**
 * When a period's add row starts a to-do: its hour, 09:00, 12:00 or 17:00, while that is ahead;
 * past it, the next full hour still in the period, so a to-do it adds is never overdue as it lands;
 * none once no full hour is left, where the row asks for a time (backlog item 575).
 *
 * @param period - The period
 * @param now - The moment
 * @returns The moment, or null for none
 */
export function presetAt(period: Period, now: number): number | null {
  const at = hourOn(now, PERIODS.find((each) => each.id === period)!.anchor);
  if (now < at) return at;
  const next = hourOn(now, new Date(now).getHours() + 1);
  return next < periodEnd(period, now) ? next : null;
}

/**
 * How long until the next full hour on the wall clock, when a period's preset moves, a period
 * ends, or an add row's draft can go stale.
 *
 * @param now - The moment
 * @returns Milliseconds until then
 */
export function untilNextHour(now: number): number {
  return hourOn(now, new Date(now).getHours() + 1) - now;
}

/**
 * Today's rows by section (backlog item 546): Today's rows (`todayRows`), those of an earlier day
 * under Overdue, today's with no time under Any Time, and today's timed ones in their period,
 * overdue or not.
 *
 * @param model - The model
 * @param kept - Rows kept in place
 * @returns The sections
 */
export function todaySections(model: Model, kept: Kept): TodaySections {
  const { overdue, today } = todayRows(model, kept);
  const now = new Date(model.now);
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const sections: TodaySections = {
    overdue: [],
    anyTime: [],
    morning: [],
    afternoon: [],
    tonight: [],
  };
  // Overdue rows first, so a period holds those whose time passed before the rest, in time order.
  for (const row of [...overdue, ...today]) {
    const due = row.item.due;
    if (!row.due.dayKey || row.due.dayKey < todayKey) sections.overdue.push(row);
    else if (due.kind === 'datetime') sections[periodOf(due.at)].push(row);
    else sections.anyTime.push(row);
  }
  return sections;
}
