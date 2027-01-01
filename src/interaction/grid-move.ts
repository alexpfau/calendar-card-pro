/**
 * An event a drag moves in a grid: which events may be moved, where the pointer puts one, and
 * the change Home Assistant is sent once it is dropped.
 *
 * No DOM here. The recognizer in `calendar-card-pro.ts` reads the day and the height under the
 * pointer and draws the moved event as it draws a new one (`GridEditsController.paintNew`).
 */

import type { EventWrite } from './calendar-writes';
import type { DetailEntry } from './event-details';
import type { EventTimes } from './event-times';
import * as Times from './event-times';
import { atMinute, dayOf } from './grid-draft';
import * as Constants from '../config/constants';
import type { Translations } from '../config/types';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import { formatTime } from '../utils/format';
import * as Zone from '../utils/zone';

/** Where a pointer is in a grid's time area: a day, and how far into it, unrounded. */
export interface MovePoint {
  /** The day, as any moment of it. */
  readonly timestamp: number;
  /** Minutes from the day's midnight, with their fraction. */
  readonly minute: number;
}

/**
 * The minute a point in a grid's time area stands for, unrounded, so a drag can move an event by
 * how far the pointer went rather than to the slot it is in. Held to the area, as `minuteAt`
 * holds it, so a pointer above or below the area moves the event no further.
 *
 * @param rect - The area's client rect
 * @param y - The pointer's viewport y
 * @param startMin - First minute the area shows
 * @param endMin - Minute it ends at, exclusive
 * @returns Minutes from midnight
 */
export function preciseMinuteAt(
  rect: { top: number; height: number },
  y: number,
  startMin: number,
  endMin: number,
): number {
  const span = endMin - startMin;
  if (!(rect.height > 0) || !(span > 0)) return startMin;
  return startMin + Math.min(1, Math.max(0, (y - rect.top) / rect.height)) * span;
}

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/**
 * Whether a drag is off the calendar, past the card's edges or over the to-do sidebar docked beside
 * the days, or below the last hour where room is left under it, by more than a slip (`DROP_SLIP`), where
 * letting go changes nothing.
 *
 * @param card - The card's client rect; one without a size, as before it is laid out, has no outside
 * @param at - The pointer
 * @param sidebar - The docked sidebar's client rect, where there is one. What stands over it, the
 *   card's header, is still the card
 * @param hoursEnd - Where the last hour ends, where room is left under it
 * @returns True off the calendar
 */
export function isOffCalendar(
  card: Box,
  at: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>,
  sidebar?: Box,
  hoursEnd = Infinity,
): boolean {
  if (!(card.right > card.left) || !(card.bottom > card.top)) return false;
  const { clientX: x, clientY: y } = at;
  const slip = at.pointerType === 'mouse' ? Constants.UI.DROP_SLIP : Constants.UI.DROP_SLIP_TOUCH;
  if (x < card.left - slip || x > card.right + slip) return true;
  if (y < card.top - slip || y > Math.min(card.bottom, hoursEnd) + slip) return true;
  if (!sidebar || !(sidebar.right > sidebar.left) || y < sidebar.top) return false;
  const isAfter = sidebar.left + sidebar.right > card.left + card.right;
  return isAfter ? x > sidebar.left + slip : x < sidebar.right - slip;
}

/**
 * An event's times, where a drag may move it: a timed event that starts and ends on one day,
 * an end at the following midnight included. An all-day event, one that runs over several days
 * and one whose times cannot be read move by the popover only.
 *
 * @param entry - The event as stored
 * @returns Its span, or undefined where it may not be dragged
 */
export function movableTimes(entry: DetailEntry): EventTimes | undefined {
  const times = Times.timesFromEntry(entry.dtstart, entry.dtend);
  if (!times || times.allDay) return undefined;
  const start = times.start.getTime();
  const end = times.end.getTime();
  if (end < start) return undefined;
  return dayOf(start) === dayOf(Math.max(start, end - 1)) ? times : undefined;
}

/**
 * Where a drag puts an event: moved by whole quarter hours (`ADD_SLOT_MINUTES`), as many as the
 * pointer went up or down from where it grabbed the event, and by as many days as it went
 * across. Its minute within the quarter stays, so an event at 10:10 moves to 10:25 or 9:55, and
 * so does its length in time, which a clock change on either day would otherwise stretch or
 * shrink. It stays on the day it is dropped on, its end at that day's midnight at the latest,
 * and in the repeated hour of a day the clocks go back, at the offset it had. And a quarter hour of
 * it, or all of a shorter one, stays within the hours drawn: a pointer at their edge that grabbed it
 * by its other end would take it to where nothing shows it.
 *
 * @param times - The event's span, from `movableTimes`, or a to-do's, which has no length
 * @param grab - Where the pointer grabbed it
 * @param at - Where the pointer is now
 * @param hours - The hours the day draws, in minutes; all of them unless told
 * @returns The span it would have, or undefined if it cannot fit on the destination day
 */
export function movedTimes(
  times: EventTimes,
  grab: MovePoint,
  at: MovePoint,
  hours: { readonly startMin: number; readonly endMin: number } = { startMin: 0, endMin: 24 * 60 },
): EventTimes | undefined {
  const step = Constants.UI.ADD_SLOT_MINUTES;
  const start = times.start;
  const length = times.end.getTime() - start.getTime();
  const startMin = Zone.hours(start) * 60 + Zone.minutes(start);
  const lowest = Math.ceil(-startMin / step);
  const days = getCalendarDayDiff(new Date(dayOf(grab.timestamp)), new Date(dayOf(at.timestamp)));
  const day = addDays(start, days);
  const nextDay = addDays(day, 1).getTime();
  if (length > nextDay - day.getTime()) return undefined;
  // It starts on the day, and it ends there too, at the next midnight at the latest: a move
  // never makes a single-day event run into a day the grid may not even show. The quarter it may
  // reach is reckoned on a 24-hour day, or on the day's own length where the clocks go back: a
  // 25-hour day can end an event that starts up to an hour later, where its repeated hour is its
  // last (backlog item 903). The search below settles the exact quarter.
  const dayMs = Math.max(24 * 3_600_000, nextDay - day.getTime());
  const highest = Math.max(
    lowest,
    Math.min(
      Math.floor((24 * 60 - 1 - startMin) / step),
      Math.floor((dayMs - startMin * 60_000 - length) / (step * 60_000)),
    ),
  );
  const lengthMin = length / 60_000;
  const seen = Math.min(step, lengthMin);
  // One that shows less than that already may stay as it is.
  const first = Math.min(0, Math.ceil((hours.startMin + seen - lengthMin - startMin) / step));
  const last = Math.max(0, Math.floor((hours.endMin - Math.max(1, seen) - startMin) / step));
  const pointed = Math.max(first, Math.min(last, Math.round((at.minute - grab.minute) / step)));
  const steps = Math.min(highest, Math.max(lowest, pointed));
  const place = (count: number) => {
    const wall = atMinute(day.getTime(), startMin + count * step);
    Zone.setSeconds(wall, Zone.seconds(start), Zone.milliseconds(start));
    // A wall-clock time the clocks pass twice, as they go back, is read as its first passing.
    // Where the event was in the second, at the offset it keeps there, it stays in the second,
    // so a move down never lands earlier than where it began.
    const shift = (Zone.offset(start) - Zone.offset(wall)) * 60_000;
    const again = new Date(wall.getTime() + shift);
    return shift !== 0 && sameWallClock(again, wall) ? again : wall;
  };
  // On a clock-change day, a quarter the reckoning allows can still end after midnight.
  for (let count = steps; count >= lowest; count--) {
    const newStart = place(count);
    const end = newStart.getTime() + length;
    if (newStart.getTime() < nextDay && end <= nextDay) {
      return { allDay: false, start: newStart, end: new Date(end) };
    }
  }
  return undefined;
}

/**
 * Whether two instants read the same on the local wall clock, to the second.
 *
 * @param a - One instant
 * @param b - The other
 * @returns True for the same local date and time
 */
function sameWallClock(a: Date, b: Date): boolean {
  return (
    getLocalDateKey(a) === getLocalDateKey(b) &&
    Zone.hours(a) === Zone.hours(b) &&
    Zone.minutes(a) === Zone.minutes(b) &&
    Zone.seconds(a) === Zone.seconds(b)
  );
}

/**
 * The change a drop writes: the event as stored, at its new times. A field the event does not
 * carry is left out rather than written empty.
 *
 * @param entry - The event as stored
 * @param times - Its new span
 * @returns The event to write
 */
export function moveWrite(entry: DetailEntry, times: EventTimes): EventWrite {
  return {
    summary: entry.summary,
    ...Times.writeTimes(times),
    ...(entry.description !== undefined && { description: entry.description }),
    ...(entry.location !== undefined && { location: entry.location }),
  };
}

/**
 * What Home Assistant's notification says once a drop has moved an event (`movedTo`): its new
 * start, written as the card's rows write a time, with the weekday before it where the event
 * moved to another day, since the time alone would then read as though nothing changed.
 *
 * @param from - The event's span before the move
 * @param to - Its span now
 * @param translations - The card's strings, in its language
 * @param use24h - Whether the card writes times on a 24-hour clock
 * @param twoDigitHours - `time_two_digit_hours`
 * @param language - The card's language, for a 12-hour day period
 * @returns The message
 */
export function movedMessage(
  from: EventTimes,
  to: EventTimes,
  translations: Translations,
  use24h: boolean,
  twoDigitHours = false,
  language?: string,
): string {
  // A to-do without a time says its day alone.
  if (to.allDay) {
    return translations.movedTo.replace('{time}', translations.fullDaysOfWeek[Zone.day(to.start)]);
  }
  const time = formatTime(to.start, use24h, twoDigitHours, language);
  const otherDay = getLocalDateKey(to.start) !== getLocalDateKey(from.start);
  const when = otherDay ? `${translations.daysOfWeek[Zone.day(to.start)]} ${time}` : time;
  return translations.movedTo.replace('{time}', when);
}

/** What names the event a drag moves, among those a render draws. */
export interface MoveKey {
  readonly entityId: string;
  readonly uid: string;
  readonly recurrenceId?: string;
  /** Its stored span. */
  readonly times: EventTimes;
}

/**
 * Whether a rendered event is the one a drag moves: same calendar, uid, occurrence and stored
 * span. The span is what tells the event where it was from the event where a refresh has put
 * it since, which the grid may draw in the same element.
 *
 * @param key - The event moved
 * @param entityId - The rendered event's calendar
 * @param entry - The rendered event as stored
 * @returns True for the same event at the same times
 */
export function isMoveOrigin(
  key: MoveKey,
  entityId: string | undefined,
  entry: DetailEntry | undefined,
): boolean {
  if (!entry || entityId !== key.entityId || entry.uid !== key.uid) return false;
  if ((entry.recurrence_id ?? undefined) !== key.recurrenceId) return false;
  const times = Times.timesFromEntry(entry.dtstart, entry.dtend);
  return times !== undefined && Times.sameTimes(times, key.times);
}
