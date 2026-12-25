/**
 * `idle_return` as the card reads it: after how many minutes, what goes back, and on which devices.
 *
 * Nothing is assumed. A phone that shows a wall's card must not start over because a line was left
 * out, so unless both the minutes and the devices make sense, nothing returns anywhere.
 */

import { isConfigBlock } from '../utils/helpers';
import type { VisibilityCondition } from '../utils/visibility';

/** What of a card can go back to its start. */
export const RETURN_PARTS = ['view', 'today', 'calendars'] as const;
export type ReturnPart = (typeof RETURN_PARTS)[number];

/** A return that can happen. */
export interface IdleReturnSetup {
  /** Whole minutes, at least 1. */
  readonly minutes: number;
  readonly parts: ReadonlySet<ReturnPart>;
  /** Every device, or those that meet all of the conditions. */
  readonly devices: 'all' | ReadonlyArray<VisibilityCondition>;
}

/** Why a written `idle_return` returns nothing. */
export type IdleReturnProblem = 'minutes' | 'to' | 'devices';

/**
 * Reads `idle_return`.
 *
 * @param written - The block as written
 * @returns The return, or what keeps it from ever happening; undefined for a card that asks for none
 */
export function readIdleReturn(written: unknown): IdleReturnSetup | IdleReturnProblem | undefined {
  if (!isConfigBlock(written) || written.minutes === undefined || written.minutes === null) {
    return undefined;
  }
  const minutes = typeof written.minutes === 'string' ? Number(written.minutes) : written.minutes;
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1) return 'minutes';

  const { to } = written;
  const named = to === undefined || to === null ? RETURN_PARTS : Array.isArray(to) ? to : [to];
  const parts = RETURN_PARTS.filter((part) => named.includes(part));
  if (parts.length === 0) return 'to';

  const { devices } = written;
  const conditions = isConfigBlock(devices) ? [devices] : devices;
  if (conditions === 'all') return { minutes, parts: new Set(parts), devices: 'all' };
  if (!Array.isArray(conditions) || conditions.length === 0) return 'devices';
  return { minutes, parts: new Set(parts), devices: conditions as VisibilityCondition[] };
}
