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

/** What a calendar said before a write to one of its events (`readEvents`). */
export interface CalendarAnswer {
  /** Its events, or undefined where it didn't answer in time. */
  rows?: Types.CalendarEventData[];
  /** What arrived last meanwhile for the days the event was on, of it alone: none, where it left. */
  heard?: Types.CalendarEventData[];
}

/** The event's own rows, every date of a series, among those of its calendar. */
const rowsOf = (rows: readonly Types.CalendarEventData[], uid: string) =>
  rows.filter((row) => buildDetailEntry(row)?.uid === uid);

/** Whether an event is on any of some days. */
function isIn(times: Times.EventTimes, from: number, until: number): boolean {
  const end = times.allDay ? addDaysKeepingTime(times.end, 1) : times.end;
  return times.start.getTime() < until && end.getTime() > from;
}

/** Whether two answers say the same of an event, in the days both were asked for. */
function agree(uid: string, a: Arrival, b: Arrival): boolean {
  const from = Math.max(a.window.start.getTime(), b.window.start.getTime());
  const until = Math.min(a.window.end.getTime(), b.window.end.getTime());
  const said = ({ events }: Arrival) =>
    fingerprintEvents(
      rowsOf(events, uid).filter((row) => {
        const entry = buildDetailEntry(row);
        const times = entry && Times.timesFromEntry(entry.dtstart, entry.dtend);
        return times !== undefined && isIn(times, from, until);
      }),
    );
  return said(a) === said(b);
}

/**
 * Read a calendar's events, before a write to one of them that depends on what it holds now.
 *
 * Its answer may be older than what arrives while it is on its way, a push or another card's load,
 * and which of the two was read first can't be told. So where they disagree about the event, the
 * calendar is read again, for as long as the wait lasts.
 *
 * @param hass - Home Assistant instance
 * @param entityId - The calendar
 * @param span - The time to read
 * @param wait - How long to wait for its answer, in milliseconds
 * @param uid - The event's identifier
 * @param at - Its times when it was last read
 * @returns What it said
 */
export async function readEvents(
  hass: Types.Hass,
  entityId: string,
  span: { start: Date; end: Date },
  wait: number,
  uid: string,
  at: Times.EventTimes,
): Promise<CalendarAnswer> {
  const until = Date.now() + wait;
  const keyOf = ({ start, end }: Arrival['window']) => `${start.getTime()} ${end.getTime()}`;
  let heard: Types.CalendarEventData[] | undefined;
  do {
    // By window: a later answer for the same days takes the place of an earlier one.
    const arrived = new Map<string, Arrival>();
    const deaf = overhear(entityId, (arrival) => {
      const key = keyOf(arrival.window);
      arrived.delete(key);
      arrived.set(key, arrival);
    });
    const rows = await readOnce(hass, entityId, span, until - Date.now()).finally(deaf);
    // This read's own answer is told as any other is.
    arrived.delete(keyOf(span));
    const others = [...arrived.values()];
    for (const { window, events } of others) {
      if (isIn(at, window.start.getTime(), window.end.getTime())) heard = rowsOf(events, uid);
    }
    if (!rows || others.every((other) => agree(uid, other, { window: span, events: rows }))) {
      return { rows, heard };
    }
  } while (Date.now() < until);
  return { heard };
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
