/**
 * Which twelve months Year shows, and what a calendar has to know of each: plain numbers, so that
 * nothing drawn from them does a time zone's or a clock change's arithmetic. Only "which month is it
 * now" and "which weekday is the 1st" go through the card's time zone.
 */

import { daysInMonth } from '../utils/month-day';
import * as Zone from '../utils/zone';

/** One month of a year. */
export interface YearMonth {
  readonly year: number;
  /** 0 for January. */
  readonly month: number;
  readonly days: number;
  /** The weekday of the 1st, 0 for Sunday. */
  readonly startsOn: number;
}

const MONTHS = 12;

/** A month's first day. */
export const firstOf = ({ year, month }: YearMonth): Date => Zone.at(year, month, 1);

/**
 * A month as a number.
 *
 * @param month - The month
 * @returns The months since year 0
 */
export const monthNumber = ({ year, month }: Pick<YearMonth, 'year' | 'month'>): number =>
  year * MONTHS + month;

/**
 * The month a year of the card's begins with, 0 for January, or null for the current one.
 *
 * @param startMonth - `year.start_month` as written
 * @returns The month; null for `current`, for nothing written and for what names no month
 */
function firstMonth(startMonth: unknown): number | null {
  if (startMonth === 'january') return 0;
  const month = typeof startMonth === 'string' ? Number(startMonth) : startMonth;
  const isMonth = Number.isInteger(month) && (month as number) >= 1;
  return isMonth && (month as number) <= MONTHS ? (month as number) - 1 : null;
}

/**
 * The twelve months of a year that holds today, or of one before or after it.
 *
 * @param startMonth - `year.start_month`: `current`, `january` or 1 to 12
 * @param now - The current moment
 * @param turned - How many years on, less than 0 for back
 * @returns The months, in order
 */
export function yearMonths(startMonth: unknown, now: Date, turned = 0): YearMonth[] {
  const year = Zone.year(now);
  const today = Zone.month(now);
  const first = firstMonth(startMonth) ?? today;
  // Counted in months since year 0, where a year that begins later than today began last year.
  const from = (year + turned - (first > today ? 1 : 0)) * MONTHS + first;
  return Array.from({ length: MONTHS }, (_, at) => {
    const month = (from + at) % MONTHS;
    const inYear = Math.floor((from + at) / MONTHS);
    return {
      year: inYear,
      month,
      days: daysInMonth(inYear, month),
      startsOn: Zone.day(Zone.at(inYear, month, 1)),
    };
  });
}
