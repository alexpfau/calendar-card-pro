/**
 * What tells one event drawn from another, wherever and however often it is drawn.
 */

import type * as Types from '../config/types';

/**
 * An event by its calendar, whose it is, and its own id and occurrence, or where the calendar gives it
 * none its title and start.
 *
 * @param event - The event, or a part of one of several days
 * @returns The key
 */
export function eventKey(event: Types.CalendarEventData): string {
  const { uid, recurrence_id: which, summary, start } = event._source ?? event;
  const own = uid ? `${uid} ${which}` : (start.dateTime ?? start.date);
  return [event._entityId, event._matchedConfig?._ownerId, summary, own].join();
}
