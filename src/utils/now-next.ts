/**
 * What Now & Next says above today's days (backlog item 785): which timed events are in progress,
 * and which one begins next.
 *
 * It reads days as the Day Panel lists them (`MonthDay.monthDayLists`), so titles, duplicates and
 * hidden calendars are what the card draws. A day's part of an event over midnight is judged by the
 * whole event.
 *
 * Imports nothing that reads Home Assistant or the page, so it is tested by its input alone.
 */

import * as Dates from './dates';
import * as Zone from './zone';
import type * as Types from '../config/types';

/** What is on, and what comes next. */
export interface NowNext {
  /** The timed events in progress that last less than a full day, in the day's order. */
  readonly running: ReadonlyArray<Types.CalendarEventData>;
  /** The next timed event to begin, however long it lasts. */
  readonly next?: Types.CalendarEventData;
}

/**
 * When a timed event begins and ends: the whole of it, where a day holds only a part.
 *
 * @param event - An event, or a day of one
 * @returns Its start and end, or null for an all-day event
 */
export function wholeSpan(event: Types.CalendarEventData): { start: Date; end: Date } | null {
  const { dateTime: start } = event._sourceStart ?? event.start;
  const { dateTime: end } = event._sourceEnd ?? event.end;
  return start && end ? { start: Zone.parse(start), end: Zone.parse(end) } : null;
}

/** Whether a row is the day its event begins on at a time of day, or a day of its own. */
export function beginsHere(event: Types.CalendarEventData): boolean {
  const at = ({ dateTime }: Types.CalendarEventData['start']) =>
    dateTime && Zone.parse(dateTime).getTime();
  return at(event.start) === at(event._sourceStart ?? event.start);
}

/**
 * Whether Now says an event: a timed one in progress that lasts less than a full day. A trip or a
 * shift around the clock is no answer to "what is on now"; it stands in the day's own events.
 *
 * @param event - An event, or a day of one
 * @param now - The current moment
 * @returns True where it does
 */
export function isOnNow(event: Types.CalendarEventData, now: Date): boolean {
  const span = wholeSpan(event);
  return (
    span !== null &&
    span.start <= now &&
    now < span.end &&
    !Dates.reachesFullDay(span.start, span.end)
  );
}

/**
 * The event among these that begins first after a moment, the first listed of several. Only the day
 * it begins on counts: a calendar that leaves that day out leaves its beginning out too, whichever
 * later day of it is listed.
 */
function firstAfter(
  events: ReadonlyArray<Types.CalendarEventData>,
  now: Date,
): Types.CalendarEventData | undefined {
  let first: { event: Types.CalendarEventData; at: number } | undefined;
  for (const event of events) {
    const at = wholeSpan(event)?.start.getTime();
    if (at === undefined || at <= now.getTime() || !beginsHere(event)) continue;
    if (!first || at < first.at) first = { event, at };
  }
  return first?.event;
}

/**
 * What is on now and what comes next.
 *
 * An event ending the minute the next begins is on until then: at that minute the one is over and
 * the other on.
 *
 * @param today - Today's events, as the Day Panel lists them
 * @param later - The events of each day after today, asked only once today has none to come
 * @param now - The current moment
 * @returns The events
 */
export function nowAndNext(
  today: ReadonlyArray<Types.CalendarEventData>,
  later: () => ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>,
  now: Date,
): NowNext {
  return {
    running: today.filter((event) => isOnNow(event, now)),
    next: firstAfter(today, now) ?? firstAfter(later().flat(), now),
  };
}
