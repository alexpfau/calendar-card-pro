/**
 * Reading a calendar once, for a write that depends on what it holds now. A module of its own,
 * since the editor takes `calendar-writes.ts` and must not take the card's loading along.
 */

import type * as Types from '../config/types';
import { fetchEvents } from '../utils/events';

/** How long a write over a series waits to read it first, in milliseconds. */
const READ_TIMEOUT = 15000;

/**
 * Read a calendar's events, before a write that depends on what it holds now.
 *
 * @param hass - Home Assistant instance
 * @param entityId - The calendar
 * @param span - The time to read
 * @returns Its events, or undefined where it doesn't answer within `READ_TIMEOUT`
 */
export async function readEvents(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
): Promise<Types.CalendarEventData[] | undefined> {
  let timer: number | undefined;
  const answer = await Promise.race([
    fetchEvents(hass, [{ entity: entityId }], span),
    new Promise<undefined>((resolve) => {
      timer = window.setTimeout(resolve, READ_TIMEOUT);
    }),
  ]);
  clearTimeout(timer);
  return answer?.failedEntities.length === 0 ? answer.events : undefined;
}
