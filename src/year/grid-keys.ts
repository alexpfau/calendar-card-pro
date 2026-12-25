/**
 * The Planner as a grid of days for the keyboard: one tab stop, the day last looked at, and the
 * arrows between days and months. A year's rows are months, so up and down go to the same date of
 * another one, and the names of the months stand before their 1st.
 */

import { daysInMonth } from '../utils/month-day';
import * as Zone from '../utils/zone';

/** What a key does in the Planner. */
export type GridMove =
  | { readonly to: Date }
  /** The month's name, of the month a day is in. */
  | { readonly name: Date }
  | { readonly turn: -1 | 1 };

/** The same date some months on, or the last one that month has. */
function monthsOn(day: Date, by: number): Date {
  const first = Zone.at(Zone.year(day), Zone.month(day) + by, 1);
  const [year, month] = [Zone.year(first), Zone.month(first)];
  return Zone.at(year, month, Math.min(Zone.date(day), daysInMonth(year, month)));
}

/**
 * Where a key leads from a day, or from the name of its month.
 *
 * @param key - The key
 * @param day - The day
 * @param onName - Whether the name is what has focus
 * @param rightToLeft - Whether the card reads so
 * @returns The move, or undefined for a key that isn't the grid's
 */
export function gridMove(
  key: string,
  day: Date,
  onName: boolean,
  rightToLeft: boolean,
): GridMove | undefined {
  const [year, month, date] = [Zone.year(day), Zone.month(day), Zone.date(day)];
  const forward = rightToLeft ? 'ArrowLeft' : 'ArrowRight';
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowRight':
      if (key === forward) return { to: Zone.at(year, month, onName ? 1 : date + 1) };
      if (onName) return undefined;
      return date === 1 ? { name: day } : { to: Zone.at(year, month, date - 1) };
    case 'ArrowUp':
    case 'ArrowDown': {
      const to = monthsOn(day, key === 'ArrowUp' ? -1 : 1);
      return onName ? { name: to } : { to };
    }
    case 'Home':
      return { to: Zone.at(year, month, 1) };
    case 'End':
      return { to: Zone.at(year, month, daysInMonth(year, month)) };
    case 'PageUp':
    case 'PageDown':
      return { turn: key === 'PageUp' ? -1 : 1 };
    default:
      return undefined;
  }
}

/**
 * The same date of another year, February 29 becoming the 28th.
 *
 * @param day - The day
 * @param by - How many years on
 * @returns It
 */
export const yearsOn = (day: Date, by: number): Date => monthsOn(day, by * 12);
