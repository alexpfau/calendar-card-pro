/**
 * Reading a calendar once, for a write that depends on what it holds now. A module of its own,
 * since the editor takes `calendar-writes.ts` and must not take the card's loading along.
 */

import { type DetailEntry, buildDetailEntry } from './event-details';
import * as Times from './event-times';
import type * as Types from '../config/types';
import { addDaysKeepingTime } from '../utils/dates';
import { fetchEvents } from '../utils/events';
import { type Arrival, fingerprintEvents, overhear } from '../utils/live-calendars';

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

type Rows = readonly Types.CalendarEventData[];

/** What a calendar says before a write to one of its events (`readEvents`). */
export interface CalendarAnswer {
  /** Its events; undefined where it gave no answer in time that agrees with what arrived. */
  rows?: Rows;
  /** Everything that was said of the event's identifier meanwhile, by any answer or push. */
  said: Rows;
}

/** Every day there is, for what counts wherever it is. */
const ALWAYS = { start: new Date(-864e13), end: new Date(864e13) };

/** Whether an answer lacks something of an event another one has on the days both are about. */
function lacks(answer: Arrival, other: Arrival, isIt: (row: Rows[number]) => boolean): boolean {
  const says = (row: Rows[number]) => fingerprintEvents([row]);
  const known = new Set(answer.events.filter(isIt).map(says));
  return other.events.some((row) => {
    if (!isIt(row) || known.has(says(row))) return false;
    const entry = buildDetailEntry(row);
    const times = entry && Times.timesFromEntry(entry.dtstart, entry.dtend);
    if (!times) return false;
    const end = times.allDay ? addDaysKeepingTime(times.end, 1) : times.end;
    return times.start < answer.window.end && end > answer.window.start;
  });
}

/**
 * Read a calendar's events, before a write to one of them that depends on what it holds now.
 *
 * Its answer may be older than what arrives while it is on its way, a push or another card's load,
 * or newer; which can't be told. So where the two differ about the event, the calendar is read once
 * more: that read began after both. What arrives is a reason to read again, and never an answer.
 *
 * @param hass - Home Assistant instance
 * @param entityId - The calendar
 * @param span - The time to read
 * @param wait - How long to wait for its answer, in milliseconds
 * @param event - The event's identifiers
 * @param series - Where the write is for more than this date, so that every date of its series
 *   counts: `cut` where the calendar may answer for fewer days than it is asked. An answer without
 *   the event then says nothing of it, and isn't read again
 * @param stop - Ends the read at once, which then reads no further and has no answer
 * @returns What it says
 */
export async function readEvents(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
  wait: number,
  { uid, recurrence_id: slot }: Pick<DetailEntry, 'uid' | 'recurrence_id'>,
  series?: 'whole' | 'cut',
  stop?: AbortSignal,
): Promise<CalendarAnswer> {
  const until = Date.now() + wait;
  const isAny = (row: Rows[number]) => row?.uid === uid && Boolean(row.start);
  const isIt = (row: Rows[number]) => isAny(row) && (!slot || row.recurrence_id === slot);
  const counts = series ? isAny : isIt;
  // This read's own answer too, which agrees with itself.
  const arrived: Arrival[] = [];
  const deaf = overhear(entityId, (arrival) => arrived.push(arrival));
  let rows: Rows | undefined;
  try {
    do {
      const before = arrived.length;
      const events = await readOnce(hass, entityId, span, until - Date.now(), stop);
      if (!events || stop?.aborted) break;
      // One date counts wherever it is said to be, a series in the days that were read.
      const answer = { window: series ? span : ALWAYS, events };
      const differs = (each: Arrival) => lacks(answer, each, counts) || lacks(each, answer, counts);
      const silent = series === 'cut' && !events.some(isIt);
      if (silent || !arrived.slice(before).some(differs)) rows = events;
    } while (!rows && Date.now() < until);
  } finally {
    deaf();
  }
  return { rows, said: arrived.flatMap(({ events }) => events.filter(isAny)) };
}

/** One read of a calendar's events (`readEvents`), or undefined without an answer in time. */
async function readOnce(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
  wait: number,
  stop?: AbortSignal,
): Promise<Types.CalendarEventData[] | undefined> {
  let timer: number | undefined;
  const answer = await Promise.race([
    fetchEvents(hass, [{ entity: entityId }], span, undefined, false, stop),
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
    // Another event's row may be anything.
    if (row.uid !== event?.uid || !row.start) continue;
    const entry = buildDetailEntry(row);
    const same = (entry?.recurrence_id || undefined) === (event?.recurrence_id || undefined);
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
