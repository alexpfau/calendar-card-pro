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

/**
 * An event by its calendar, whose it is, and its own id and occurrence alone, which stay as its title
 * or its time is edited. Asked only where {@link eventKey} finds nothing: a calendar may give the
 * occurrences of a series one id and nothing to tell them apart by.
 *
 * @param event - The event, or a part of one of several days
 * @returns The identity, or undefined where the calendar gives it no id
 */
export function eventIdentity(event: Types.CalendarEventData): string | undefined {
  const { uid, recurrence_id: which } = event._source ?? event;
  return uid ? [event._entityId, event._matchedConfig?._ownerId, uid, which].join() : undefined;
}
