/**
 * Reading a calendar once, for a write that depends on what it holds now. A module of its own,
 * since the editor takes `calendar-writes.ts` and must not take the card's loading along.
 */

import { type DetailEntry, buildDetailEntry } from './event-details';
import * as Times from './event-times';
import type * as Types from '../config/types';
import { addDaysKeepingTime } from '../utils/dates';
import { fetchEvents } from '../utils/events';

/** How long a write of one event waits to read it as it stands now, in milliseconds. */
export const EVENT_WAIT = 5000;

/** How many days either side of its times one event is looked for, which it may have moved by. */
const EVENT_REACH = 31;

/**
 * The days one event is looked for in, wide enough to find it where it was moved elsewhere. A day
 * more at the end, since an all-day event's end is its last day here, and the next one there.
 *
 * @param times - The times it had when it was last read
 * @returns The span to ask Home Assistant for
 */
export function eventWindow(times: Times.EventTimes): { start: Date; end: Date } {
  return {
    start: addDaysKeepingTime(times.start, -EVENT_REACH),
    end: addDaysKeepingTime(times.end, EVENT_REACH + 1),
  };
}

/**
 * Read a calendar's events, before a write that depends on what it holds now.
 *
 * @param hass - Home Assistant instance
 * @param entityId - The calendar
 * @param span - The time to read
 * @param wait - How long to wait for its answer, in milliseconds
 * @returns Its events, or undefined where it doesn't answer in time
 */
export async function readEvents(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
  wait: number,
): Promise<Types.CalendarEventData[] | undefined> {
  let timer: number | undefined;
  const answer = await Promise.race([
    fetchEvents(hass, [{ entity: entityId }], span),
    new Promise<undefined>((resolve) => {
      timer = window.setTimeout(resolve, wait);
    }),
  ]);
  clearTimeout(timer);
  return answer?.failedEntities.length === 0 ? answer.events : undefined;
}

/** An event as its calendar answers with it. */
export interface FoundEvent {
  row: Types.CalendarEventData;
  entry: DetailEntry;
  times: Times.EventTimes;
}

/**
 * Find an event in its calendar's answer: by its identifiers, and by its time where an integration
 * names several rows alike, each day of a series even. Whether it still repeats as it did is not
 * asked here, since that would tell another day from it by what changed.
 *
 * @param rows - The calendar's events
 * @param event - Its identifiers
 * @param at - Its times when it was last read
 * @returns The event as it stands now, or undefined where none is it, or several could be
 */
export function findEvent(
  rows: readonly Types.CalendarEventData[],
  event: Pick<DetailEntry, 'uid' | 'recurrence_id'> | undefined,
  at: Times.EventTimes,
): FoundEvent | undefined {
  // By what each says, since two answers may hold one row twice.
  const named = new Map<string, FoundEvent>();
  for (const row of rows) {
    const entry = buildDetailEntry(row);
    const same =
      entry?.uid === event?.uid &&
      (entry?.recurrence_id || undefined) === (event?.recurrence_id || undefined);
    const times = entry && same && Times.timesFromEntry(entry.dtstart, entry.dtend);
    if (!times) continue;
    const { summary, description, location, rrule } = entry;
    named.set(JSON.stringify([times, summary, description, location, rrule]), {
      row,
      entry,
      times,
    });
  }
  const all = [...named.values()];
  const fits = all.length > 1 ? all.filter(({ times }) => Times.sameTimes(times, at)) : all;
  return fits.length === 1 ? fits[0] : undefined;
}
