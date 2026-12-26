/**
 * A year as a grid of days for the keyboard: one tab stop, the day last looked at, and the arrows
 * between days and months. The Planner's rows are months, so up and down go to the same date of
 * another one, and the names of the months stand before their 1st. Where months stand side by side
 * the arrows are turned with them.
 */

import { daysInMonth } from '../utils/month-day';
import * as Zone from '../utils/zone';

/** What a key does in a year. */
export type GridMove =
  | { readonly to: Date }
  /** The month's name, of the month a day is in. */
  | { readonly name: Date }
  | { readonly turn: -1 | 1 };

/**
 * The same date some months on, or the last one that month has.
 *
 * @param day - The day
 * @param by - How many months on
 * @returns It
 */
export function monthsOn(day: Date, by: number): Date {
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
 * @param upright - Whether months stand side by side, their days one under another
 * @returns The move, or undefined for a key that isn't the grid's
 */
export function gridMove(
  key: string,
  day: Date,
  onName: boolean,
  rightToLeft: boolean,
  upright = false,
): GridMove | undefined {
  const [year, month, date] = [Zone.year(day), Zone.month(day), Zone.date(day)];
  const across = rightToLeft
    ? (['ArrowRight', 'ArrowLeft'] as const)
    : (['ArrowLeft', 'ArrowRight'] as const);
  const down = ['ArrowUp', 'ArrowDown'] as const;
  const [[dayBack, dayOn], [monthBack, monthOn]] = upright ? [down, across] : [across, down];
  switch (key) {
    case dayOn:
      return { to: Zone.at(year, month, onName ? 1 : date + 1) };
    case dayBack:
      if (onName) return undefined;
      return date === 1 ? { name: day } : { to: Zone.at(year, month, date - 1) };
    case monthBack:
    case monthOn: {
      const to = monthsOn(day, key === monthBack ? -1 : 1);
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
