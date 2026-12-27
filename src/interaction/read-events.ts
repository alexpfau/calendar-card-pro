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

type Rows = readonly Types.CalendarEventData[];

/** What came of reading a calendar before a write to one of its events (`readEvents`). */
export interface CalendarAnswer {
  /** Its events; undefined where it didn't answer in time, or where what it said isn't settled. */
  rows?: Rows;
  /** Whether it did answer, but not in agreement with what arrived meanwhile. */
  unsettled?: boolean;
  /** Everything that was said of the event's identifier meanwhile, by any answer or push. */
  said: Rows;
}

/** Whether what arrived says of an event what an answer says: all it has, and all it would have. */
function agrees({ window, events }: Arrival, rows: Rows, isIt: (row: Rows[number]) => boolean) {
  const says = (row: Rows[number]) => fingerprintEvents([row]);
  const here = rows.filter(isIt);
  const known = new Set(here.map(says));
  const there = new Set(events.filter(isIt).map(says));
  const covered = (row: Rows[number]) => {
    const entry = buildDetailEntry(row);
    const times = entry && Times.timesFromEntry(entry.dtstart, entry.dtend);
    if (!times) return false;
    const end = times.allDay ? addDaysKeepingTime(times.end, 1) : times.end;
    return times.start < window.end && end > window.start;
  };
  return (
    [...there].every((each) => known.has(each)) &&
    here.every((row) => there.has(says(row)) || !covered(row))
  );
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
 * @param cut - Whether it may answer for fewer days than it is asked: an answer without the event
 *   then says nothing of it, and isn't read again
 * @returns What came of it
 */
export async function readEvents(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
  wait: number,
  { uid, recurrence_id: slot }: Pick<DetailEntry, 'uid' | 'recurrence_id'>,
  cut = false,
): Promise<CalendarAnswer> {
  const until = Date.now() + wait;
  const isIt = (row: Rows[number]) =>
    row?.uid === uid && Boolean(row.start) && (!slot || row.recurrence_id === slot);
  // This read's own answer too, which agrees with itself.
  const arrived: Arrival[] = [];
  const deaf = overhear(entityId, (arrival) => arrived.push(arrival));
  let rows: Rows | undefined;
  let unsettled = false;
  try {
    do {
      const before = arrived.length;
      const answer = await readOnce(hass, entityId, span, until - Date.now());
      if (!answer) break;
      const says = cut && !answer.some(isIt) ? [] : arrived.slice(before);
      if (says.every((each) => agrees(each, answer, isIt))) rows = answer;
      else unsettled = true;
    } while (!rows && Date.now() < until);
  } finally {
    deaf();
  }
  const said = arrived.flatMap(({ events }) => events.filter((row) => row?.uid === uid));
  return { rows, unsettled: unsettled && !rows, said };
}

/** One read of a calendar's events (`readEvents`), or undefined where it doesn't answer in time. */
async function readOnce(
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
