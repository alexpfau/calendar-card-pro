/**
 * Formatting utilities for Calendar Card Pro
 * Handles formatting of dates, times, and locations for display.
 */

import {
  fullDaySpan,
  getCalendarDayDiff,
  getLocalDateKey,
  parseAllDayDate,
  reachesFullDay,
  wallClock,
} from './dates';
import * as Helpers from './helpers';
import * as Logger from './logger';
import * as Zone from './zone';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import { getRelativeTimeString, getRelativeUnitString } from '../translations/dayjs';
import { intlCache, intlLocales, intlSpeaks } from '../translations/intl-locales';
import * as Localize from '../translations/localize';

/** Day arithmetic the card reaches as `FormatUtils.*`; its one copy lives in `dates.ts`. */
export { fullDaySpan, getCalendarDayDiff, getLocalDateKey, parseAllDayDate };

//-----------------------------------------------------------------------------
// HIGH-LEVEL PUBLIC APIs
//-----------------------------------------------------------------------------

/**
 * Does this event span more than one day *as an all-day event*?
 * iCal all-day end dates are exclusive, so the visible end is one day earlier.
 *
 * @param event Calendar event
 * @returns True for an all-day event whose start and (inclusive) end fall on different days
 */
export function isMultiDayAllDayEvent(event: Types.CalendarEventData): boolean {
  if (event.start.dateTime) return false;

  const startDate = parseAllDayDate(event.start.date || '');
  const inclusiveEndDate = parseAllDayDate(event.end.date || '');
  Zone.setDate(inclusiveEndDate, Zone.date(inclusiveEndDate) - 1);

  return !Zone.sameDay(startDate, inclusiveEndDate);
}

/**
 * An event's time text, with the all-day label kept separate from the rest.
 *
 * Split because `allday_badge` draws the label as its own element. Both fields are raw:
 * capitalization belongs to whoever renders them, since the badge uppercases in CSS while
 * the joined string capitalizes only its first letter.
 */
export interface EventTimeParts {
  /**
   * The localized "all day" label, present only for an all-day event. A split middle
   * segment of a timed multi-day event carries it too, because that segment really does
   * occupy its whole day - see `splitMultiDayEvent` in `events.ts`.
   */
  allDayLabel?: string;

  /**
   * Everything the label does not cover. Empty for a single-day all-day event, which has
   * nothing to say beyond the label itself.
   */
  text: string;

  /**
   * The trailing separator and end time of `text`, when dropping it would still leave a
   * true statement. Always a suffix of `text`, and never the whole of it.
   *
   * Present only for a single-day timed event drawn with `show_end_time`, because that is
   * the only shape whose end time is recoverable from somewhere else: in grid view the
   * block's bottom edge already draws it, so a row reduced to its start time has lost
   * nothing. A multi-day phrase looks equally droppable and is not — "Ends tomorrow at
   * 14:00" names a time on a day this block does not cover, so no edge of it carries that
   * information and cutting the phrase would destroy it.
   *
   * Grid builds one more droppable end of its own, never from here: on the block that
   * starts an event running past midnight, the end and the days to it, "- 1:35 (+1)"
   * (`gridTimedEventContentParts`). Nothing redraws that one either, so it is given up only
   * as a last resort, whole, which leaves a bare start time rather than a cut phrase.
   *
   * Absent, too, for an event that starts and ends in the same minute, because its `text`
   * is the start time alone and there is no end in it to drop (#625).
   *
   * Produced by the same formatter that built the string rather than found in it, so there
   * is no separator to parse and nothing here assumes a locale writes a range left to
   * right.
   */
  end?: string;

  /**
   * Which day of its event a split row is, "Day 2 of 3" (`Types.DayRow`). It stands where the row
   * would read "All day", or after `text`, "Until 17:00 · day 3 of 3", and takes the label's place
   * in the joined text. Beside a badge, which has the label, it is all that follows it.
   */
  counter?: string;

  /**
   * How long the event lasts, "(1 hr, 45 min)", present only under `show_duration`. Kept out of
   * `text` and `end`, because where it goes depends on how the parts are drawn: after the
   * joined label and text, after the text beside a badge, and in grid after the droppable end
   * (`timeTextWithDuration`, `droppableTimeEnd`). See `formatEventDuration`.
   */
  duration?: string;
}

/** The space that sets the duration after the time: no break, so it stays with what it measures. */
const DURATION_GAP = '\u00a0';

/**
 * Between the end a split row names and the day it is, "Until 17:00 · day 3 of 3". No break before
 * the dot, so a line too long for its row breaks after it.
 */
const COUNTER_SEPARATOR = '\u00a0· ';

/**
 * A split row's text with the day it is: the counter alone where the row says nothing else, or
 * after what it says, where it opens on a small letter, as it stands inside the line, and keeps to
 * one line itself. German writes its word for day, a noun, with a capital there too.
 *
 * @param parts Parts as returned by `formatEventTimeParts`
 * @param language Language code the parts were written in
 * @returns The text, and the counter where the row has one
 */
function textWithCounter({ text, counter }: EventTimeParts, language: string): string {
  if (!counter) return text;
  if (!text) return counter;
  const inside = /^de\b/i.test(language)
    ? counter
    : counter.charAt(0).toLocaleLowerCase(intlLocales(language)) + counter.slice(1);
  return `${text}${COUNTER_SEPARATOR}${inside.replace(/ /g, '\u00a0')}`;
}

/**
 * Text and duration together, as the time row draws them beside an all-day badge, which has
 * taken the label.
 *
 * @param parts Parts as returned by `formatEventTimeParts`
 * @param language Language code the parts were written in
 * @returns The text with the duration after it, or the duration alone where there is no text
 */
export function timeTextWithDuration(parts: EventTimeParts, language: string): string {
  const { duration } = parts;
  const text = textWithCounter(parts, language);
  if (!duration) return text;
  return text ? `${text}${DURATION_GAP}${duration}` : duration;
}

/**
 * The droppable end of the joined time text, duration included. Grid gives the end time up
 * first, since a block's bottom edge says when it ends, and the duration after it
 * (`durationSuffix`). The duration alone is droppable where there is no end time to drop with
 * it, as under `show_end_time: false`.
 *
 * @param parts Parts as returned by `formatEventTimeParts`
 * @returns A suffix of the joined text, or undefined where none can go
 */
export function droppableTimeEnd({
  end,
  duration,
  allDayLabel,
}: EventTimeParts): string | undefined {
  if (!duration || allDayLabel !== undefined) return end;
  return `${end ?? ''}${DURATION_GAP}${duration}`;
}

/**
 * The duration as it ends `droppableTimeEnd`, the gap before it included, which grid keeps after
 * giving up the end time before it.
 *
 * @param parts Parts as returned by `formatEventTimeParts`
 * @returns A suffix of the droppable end, or undefined where it has no duration
 */
export function durationSuffix({ duration, allDayLabel }: EventTimeParts): string | undefined {
  return duration && allDayLabel === undefined ? `${DURATION_GAP}${duration}` : undefined;
}

/**
 * Generates a human-readable time string for calendar events
 *
 * @param event Calendar event
 * @param config Card configuration
 * @param language Language code
 * @param hass Home Assistant object for system time format detection
 * @returns Formatted time string
 */
export function formatEventTime(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): string {
  return joinEventTimeParts(formatEventTimeParts(event, config, language, hass), language);
}

/**
 * Rejoin time parts into the single string the card shows when `allday_badge` is off.
 *
 * The separator and the capitalization live here rather than in `formatEventTimeParts`, so the
 * badge path can take the same parts and present them differently without either path
 * reimplementing the other. The separator is the language's own: "All day, ends tomorrow",
 * "整天，明天结束".
 *
 * @param parts Parts as returned by `formatEventTimeParts`
 * @param language Language code the parts were written in
 * @returns The joined, capitalized time string
 */
export function joinEventTimeParts(parts: EventTimeParts, language: string): string {
  const { allDayLabel, text, duration, counter } = parts;
  const after = duration ? `${DURATION_GAP}${duration}` : '';
  if (allDayLabel === undefined || counter) {
    return capitalizeLine(`${textWithCounter(parts, language)}${after}`);
  }

  const { separator } = Localize.getTranslations(language);
  return capitalizeFirstLetter(
    `${text ? `${allDayLabel}${separator}${text}` : allDayLabel}${after}`,
  );
}

/**
 * Generates an event's time text as parts, so the all-day label can be drawn on its own.
 *
 * `formatEventTime` is exactly the join of what this returns, which is what keeps the two
 * from drifting: any change here that moves the joined string fails the existing
 * `formatEventTime` tests rather than passing quietly.
 *
 * @param event Calendar event
 * @param config Card configuration
 * @param language Language code
 * @param hass Home Assistant object for system time format detection
 * @returns The all-day label where the event has one, and the remaining time text
 */
export function formatEventTimeParts(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): EventTimeParts {
  const parts = timeTextParts(event, config, language, hass);
  const duration = config.show_duration ? formatEventDuration(event, language) : null;
  return duration ? { ...parts, duration } : parts;
}

/**
 * The time text and the all-day label, without the duration.
 *
 * @param event Calendar event
 * @param config Card configuration
 * @param language Language code
 * @param hass Home Assistant object for system time format detection
 * @returns The all-day label where the event has one, and the remaining time text
 */
function timeTextParts(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): EventTimeParts {
  const isAllDayEvent = !event.start.dateTime;

  let startDate;
  let endDate;

  if (isAllDayEvent) {
    startDate = parseAllDayDate(event.start.date || '');
    endDate = parseAllDayDate(event.end.date || '');
  } else {
    startDate = Zone.parse(event.start.dateTime || '');
    endDate = Zone.parse(event.end.dateTime || '');
  }

  const translations = Localize.getTranslations(language);
  const daySplit = daySplitParts(event, config, language, hass);
  if (daySplit) return daySplit;

  if (isAllDayEvent) {
    const adjustedEndDate = new Date(endDate);
    Zone.setDate(adjustedEndDate, Zone.date(adjustedEndDate) - 1);

    if (!Zone.sameDay(startDate, adjustedEndDate)) {
      return {
        allDayLabel: translations.allDay,
        text: formatMultiDayAllDayEnd(adjustedEndDate, language, translations),
      };
    }

    return { allDayLabel: translations.allDay, text: '' };
  }

  const use24h = resolveTimeFormat24h(config, hass);

  // A day of a timed event List or Column split across its days. Neither the moment the split
  // falls (23:59) nor the midnight the last day starts at is the event's, and a row is often
  // read without the others: Month's day list shows one day. So the first day reads as the
  // event does unsplit, from its start to its own end, and the last names only its end, as a
  // wide month's later day does: "until 1:35".
  const splitRow = splitTimedRow(event);
  if (splitRow?.row === 'first') {
    if (!config.show_end_time) {
      return { text: formatTime(startDate, use24h, config.time_two_digit_hours, language) };
    }
    return {
      text: formatMultiDayTime(
        startDate,
        splitRow.end,
        language,
        translations,
        use24h,
        config.time_two_digit_hours,
        true,
      ),
    };
  }
  if (splitRow?.row === 'last') {
    const end = formatTime(endDate, use24h, config.time_two_digit_hours, language);
    return { text: translations.untilTime.replace('{time}', () => end) };
  }

  if (!Zone.sameDay(startDate, endDate)) {
    return {
      text: formatMultiDayTime(
        startDate,
        endDate,
        language,
        translations,
        use24h,
        config.time_two_digit_hours,
      ),
    };
  }

  return {
    ...formatSingleDayTime(
      startDate,
      endDate,
      config.show_end_time,
      use24h,
      config.time_two_digit_hours,
      language,
    ),
  };
}

/**
 * The time text of one day of a split event a day or more long, as its row says it
 * (`Types.DayRow`), or null for any other row, and for a timed event's first day, whose text is any
 * split row's (`timeTextParts`).
 *
 * @param event Calendar event, or a row of one
 * @param config Card configuration
 * @param language Language code
 * @param hass Home Assistant object for system time format detection
 * @returns The parts, or null
 */
function daySplitParts(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): EventTimeParts | null {
  const { row, day, days } = event._dayOfEvent ?? {};
  const { _sourceStart: start, _sourceEnd: end } = event;
  if (!row || day == null || days === undefined || !start || !end) return null;

  const translations = Localize.getTranslations(language);
  const counter = formatDayOfEvent(day, days, language);
  const allDay = event.start.dateTime ? {} : { allDayLabel: translations.allDay };
  const split = splitTimedRow(event);

  // The last day of a timed event names its end wherever it stands, and the day after it.
  if (split?.row === 'last') {
    const use24h = resolveTimeFormat24h(config, hass);
    const time = formatTime(split.end, use24h, config.time_two_digit_hours, language);
    return { text: translations.untilTime.replace('{time}', () => time), counter };
  }

  // The first day of a timed event names the event's own start and end, or its start alone.
  if (split) return null;

  if (row === 'start' || row === 'running') {
    const named = row === 'running' ? { counter } : {};
    if (end.date) {
      const lastDay = parseAllDayDate(end.date);
      Zone.setDate(lastDay, Zone.date(lastDay) - 1);
      return {
        ...allDay,
        text: formatMultiDayAllDayEnd(lastDay, language, translations),
        ...named,
      };
    }
    const text = formatMultiDayTime(
      Zone.parse(start.dateTime ?? ''),
      Zone.parse(end.dateTime ?? ''),
      language,
      translations,
      resolveTimeFormat24h(config, hass),
      config.time_two_digit_hours,
      false,
    );
    return { ...allDay, text, ...named };
  }

  return { ...allDay, text: '', counter };
}

/** A duration in the units the card writes one in. */
interface DurationParts {
  days: number;
  hours: number;
  minutes: number;
}

/**
 * How long an event lasts, as `show_duration` writes it after the time: "(30 min)",
 * "(1 hr, 45 min)", "(1 day, 8 hr)", "(1 day)". In a first-strong isolate, so the parentheses
 * and the words keep their own direction whichever way the row runs.
 *
 * The whole event is measured, on every row it is drawn on, so its length is there whichever of
 * its days is on screen. Where the row shows only part of the event (a day of a split event, a
 * later grid block, a banner cut off at the window's edge) the length is marked as the whole
 * event's, "(8 hr total)", or it would read as the length of the times beside it. A row that
 * shows the whole event, or `part` false, keeps plain parentheses.
 *
 * None for an event that starts and ends in the same minute, which shows its start time alone
 * (#625).
 *
 * @param event Calendar event, or a row of one
 * @param language Language code
 * @param part Whether the row shows only part of the event, where the caller knows better than
 *   the row's own stamps, as a banner does
 * @returns The duration in parentheses, or null for none
 */
export function formatEventDuration(
  event: Types.CalendarEventData,
  language: string,
  part?: boolean,
): string | null {
  const shown = shownInterval(event);
  const parts = durationParts(shown.start, shown.end);
  const text = parts ? formatDurationParts(parts, language) : null;
  if (!text) return null;
  const words =
    (part ?? shown.part)
      ? Localize.getTranslations(language).durationTotal.replace('{duration}', () => text)
      : text;
  return `\u2068(${words})\u2069`;
}

/**
 * How many days an event runs, as Dates writes it after them: "lasts 15 days". The number and its
 * unit are the browser's, as a duration's are, inside the card's `lasts` phrase.
 *
 * @param days Its days, as the day counter counts them
 * @param language Language code
 * @returns The text, or null where the browser cannot write it
 */
export function formatLasts(days: number, language: string): string | null {
  const text = formatDurationParts({ days, hours: 0, minutes: 0 }, language);
  return text ? Localize.getTranslations(language).lasts.replace('{duration}', () => text) : null;
}

/**
 * How long it is between two moments, in the words `show_duration` uses: "1 hr, 45 min".
 *
 * @param from The earlier
 * @param to The later
 * @param language Language code
 * @returns The words, or nothing where `to` isn't later
 */
export function formatSpan(from: Date, to: Date, language: string): string {
  const parts = spanParts(from, to);
  return (parts && formatDurationParts(parts, language)) || '';
}

/**
 * How long is left until an instant, as `show_time_left` writes it: "47 min left", "1 hr, 15 min
 * left", "2 days, 3 hr left". The duration is the browser's words, as `show_duration` writes one,
 * inside the card's `timeLeft` phrase, which is the only part that needs translating.
 *
 * Under a full day it is the time that will pass, rounded up to the minute, so the last minute
 * reads "1 min left" and none reads "0 min": a night when the clocks go forward is an hour shorter
 * than its clock readings say, and it says so. It never reads more than "1 day", which it reads
 * from the full day on down until the time left is under 24 hours: rounded up, the minute after
 * the full day would read "24 hr", and a night when the clocks go back is an hour longer than a
 * day. From a full day on (`reachesFullDay`) it is the wall clock, as a duration is: whole days,
 * then the hours between the two times of day, rounded up, and no minutes, which would change
 * every minute of a trip that has days left.
 *
 * @param end The instant left until
 * @param now The instant to read it at
 * @param language Language code
 * @returns The text, or null where nothing is left or the browser cannot write it
 */
export function formatTimeLeft(end: Date, now: Date, language: string): string | null {
  // Written positively: an unreadable date compares false both ways, and must not pass.
  if (!(end.getTime() > now.getTime())) return null;
  const text = formatDurationParts(timeLeftParts(now, end), language);
  return text
    ? Localize.getTranslations(language).timeLeft.replace('{duration}', () => text)
    : null;
}

/**
 * The duration `formatTimeLeft` writes, between two instants the first of which is earlier.
 *
 * @param now Start
 * @param end End
 * @returns The duration
 */
function timeLeftParts(now: Date, end: Date): DurationParts {
  if (reachesFullDay(now, end)) {
    let days = getCalendarDayDiff(now, end);
    let clock = wallClock(end) - wallClock(now);
    if (clock < 0) {
      days -= 1;
      clock += 86400000;
    }
    let hours = Math.ceil(clock / 3600000);
    if (hours >= 24) {
      days += 1;
      hours -= 24;
    }
    return { days, hours, minutes: 0 };
  }

  const minutes = Math.ceil((end.getTime() - now.getTime()) / 60000);
  if (minutes >= 1440) return { days: 1, hours: 0, minutes: 0 };
  return { days: 0, hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/**
 * The whole event a row stands for, and whether the row shows only part of it: a day of a
 * split list or column event other than its first, which shows the whole event's times (List's
 * first row does on any day), or a grid block other than the one that starts its event.
 *
 * @param event Calendar event, or a row of one
 * @returns The event's start and end, and whether the row shows part of it
 */
function shownInterval(
  event: Types.CalendarEventData,
): Pick<Types.CalendarEventData, 'start' | 'end'> & { part: boolean } {
  if (event._gridSource) {
    return {
      ...event._gridSource,
      part: event._isMultiDaySegment === true && !event._gridSegmentStartsEvent,
    };
  }
  if (event._isMultiDaySegment && event._sourceStart && event._sourceEnd) {
    // List's first row of an event speaks for all of it, whichever of its days it stands on.
    const row = event._dayOfEvent?.row;
    const whole = row === 'start' || row === 'running';
    const part = !whole && splitTimedRow(event)?.row !== 'first';
    return { start: event._sourceStart, end: event._sourceEnd, part };
  }
  return { start: event.start, end: event.end, part: false };
}

/**
 * Which day of its event a row of a timed event List or Column split is, where it is the first
 * or the last, and the event's own end. A middle day is all-day and is neither, nor is anything
 * Grid's splitter drew, nor a row whose times were put back to the whole event's, as a search
 * result's are.
 *
 * @param event A row
 * @returns The row's place and the event's end, or null
 */
export function splitTimedRow(
  event: Types.CalendarEventData,
): { row: 'first' | 'last'; end: Date } | null {
  if (!event._splitFromTimedEvent || !event.start.dateTime || !event.end.dateTime) return null;
  const sourceStart = event._sourceStart?.dateTime;
  const sourceEnd = event._sourceEnd?.dateTime;
  if (!sourceStart || !sourceEnd) return null;

  const startsEvent =
    Zone.parse(event.start.dateTime).getTime() === Zone.parse(sourceStart).getTime();
  const end = Zone.parse(sourceEnd);
  const endsEvent = Zone.parse(event.end.dateTime).getTime() === end.getTime();
  if (startsEvent === endsEvent) return null;
  return { row: startsEvent ? 'first' : 'last', end };
}

/**
 * Whether a timed event ends at the midnight after it starts, 22:00 to 0:00, which is one day's
 * event as any calendar writes it: "22:00 - 0:00". The end has to be the first instant of its
 * day and read 0:00. Not just read it: the Azores' autumn day repeats 0:00 to 0:59, and an end at
 * the second 0:00, or at 0:00:30, is past midnight. Not just be the first instant: the Azores'
 * spring day has no 00:00 and starts at 1:00, so "22:00 - 1:00" would read as an end before the
 * start. And the start must not read 0:00, so a whole day from midnight still names the day it
 * ends on rather than reading "0:00 - 0:00".
 *
 * Grid's first block of an event running past midnight and the event's details ask this.
 *
 * @param start Event start
 * @param end Event end
 * @returns True for an end at the midnight after the start
 */
export function endsAtNextMidnight(start: Date, end: Date): boolean {
  const readsMidnight = (date: Date) => Zone.hours(date) === 0 && Zone.minutes(date) === 0;
  return (
    getCalendarDayDiff(start, end) === 1 &&
    end.getTime() === Zone.at(Zone.year(end), Zone.month(end), Zone.date(end)).getTime() &&
    readsMidnight(end) &&
    !readsMidnight(start)
  );
}

/**
 * The days from a timed event's start to the date its end falls on, as Grid's first block writes
 * them after an end on a later day: "22:05 - 1:35 (+1)". The count is of local calendar days, so
 * the end and its count name one moment: "19:00 - 0:00 (+2)" ends as the second day after the
 * start begins. In a left-to-right isolate, because a right-to-left line would otherwise draw
 * "(+1)" as "(1+)", after a no-break space that keeps it on the end's line. None where the end is
 * the midnight after the start (`endsAtNextMidnight`), or on the start's own day.
 *
 * @param start Event start
 * @param end Event end
 * @returns The count, with the space before it, or an empty string
 */
export function endDayCount(start: Date, end: Date): string {
  if (endsAtNextMidnight(start, end)) return '';
  const days = getCalendarDayDiff(start, end);
  return days > 0 ? `\u00a0\u2066(+${days})\u2069` : '';
}

/**
 * How long an interval lasts, in days, hours and minutes.
 *
 * Shorter than a full day, the elapsed time, to the minute: a night when the clocks go forward
 * is an hour shorter than its clock readings say, and it says so. From a full day, the wall
 * clock: whole calendar days, then the clock time between the start's time of day and the
 * end's, so noon to noon is "1 day" whether the clocks changed in between or not. A full day is
 * the day counter's (`reachesFullDay`, which `fullDaySpan` asks too): an end on a later date at
 * or after the start's time of day, so midnight to midnight is "1 day" though it takes up one
 * date, which is too few for the day counter. All-day events count their dates, one included.
 *
 * @param start Start, as Home Assistant sent it
 * @param end End, as Home Assistant sent it
 * @returns The duration, or null for none to show
 */
function durationParts(
  start: Types.CalendarEventData['start'],
  end: Types.CalendarEventData['end'],
): DurationParts | null {
  if (start.date && end.date) {
    const days = getCalendarDayDiff(parseAllDayDate(start.date), parseAllDayDate(end.date));
    return days >= 1 ? { days, hours: 0, minutes: 0 } : null;
  }

  if (!start.dateTime || !end.dateTime) return null;
  const from = Zone.parse(start.dateTime);
  return spanParts(from, Zone.parse(end.dateTime));
}

/** How long it is between two moments, as {@link durationParts} counts. */
function spanParts(from: Date, to: Date): DurationParts | null {
  // Written positively: an unreadable date compares false both ways, and must not pass.
  if (!(to.getTime() > from.getTime()) || isSameMinute(from, to)) return null;

  if (reachesFullDay(from, to)) {
    let days = getCalendarDayDiff(from, to);
    let clock = wallClock(to) - wallClock(from);
    if (clock < 0) {
      days -= 1;
      clock += 86400000;
    }
    let minutes = Math.round(clock / 60000);
    if (minutes >= 1440) {
      days += 1;
      minutes -= 1440;
    }
    return { days, hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  }

  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000));
  return { days: 0, hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** `Intl.ListFormat`, which the project's `lib` does not declare. */
type ListFormatConstructor = new (
  locales: string[],
  options: Record<string, string>,
) => { format(items: string[]): string };

const durationFormatters = intlCache<string, ((parts: DurationParts) => string) | null>();

/**
 * Names joined as a sentence by the browser's list rules for the card's language: "Anna, Ben,
 * and Mia" in American English, "Anna, Ben and Mia" in British English. Where the browser has no
 * `Intl.ListFormat`, or cannot make one for the language, they are joined by commas.
 *
 * @param names The names, in the order they read
 * @param language Language code
 * @returns The joined names
 */
export function formatNameList(names: readonly string[], language: string): string {
  const ListFormat = (Intl as unknown as { ListFormat?: ListFormatConstructor }).ListFormat;
  try {
    if (ListFormat) {
      return new ListFormat(intlLocales(language), { type: 'conjunction', style: 'long' }).format([
        ...names,
      ]);
    }
  } catch {
    // The polyfill without the data it needs, as `durationFormatter` guards too.
  }
  return names.join(', ');
}

/**
 * A duration in the card's language, in the browser's own words: short units with days written
 * out, "1 day, 8 hr". Null where the browser cannot write it, or cannot yet: a duration is left
 * out rather than the row it belongs to.
 *
 * @param parts The duration
 * @param language Language code
 * @returns The duration's words, or null
 */
function formatDurationParts(parts: DurationParts, language: string): string | null {
  let format = durationFormatters.get(language);
  if (format === undefined) {
    format = durationFormatter(language);
    durationFormatters.set(language, format);
  }
  try {
    return format ? format(parts) : null;
  } catch {
    // Home Assistant's polyfill without the data it needs, which can fail as late as here.
    return null;
  }
}

/**
 * Make the function that writes a duration in a language: each unit by `Intl.NumberFormat`,
 * joined by `Intl.ListFormat`.
 *
 * That is what `Intl.DurationFormat` writes, with `style: 'short'` and `days: 'long'`, in every
 * card language, and it is not used for a reason. Where the browser lacks it, Home Assistant
 * installs formatjs's, which builds on the same two services and keeps the ones it first made
 * for a language. Made before the card's language data reached them, they would go on writing
 * another language after it had, which no format of the card's own can be told to forget. These
 * are, through `intlCache`, the moment the data lands.
 *
 * @param language Language code
 * @returns The function, or null where the browser cannot write durations
 */
function durationFormatter(language: string): ((parts: DurationParts) => string) | null {
  const ListFormat = (Intl as unknown as { ListFormat?: ListFormatConstructor }).ListFormat;
  try {
    const unit = (name: string, unitDisplay: string) =>
      new Intl.NumberFormat(intlLocales(language), {
        style: 'unit',
        unit: name,
        unitDisplay,
      } as Intl.NumberFormatOptions);
    const units = {
      days: unit('day', 'long'),
      hours: unit('hour', 'short'),
      minutes: unit('minute', 'short'),
    };
    const list = ListFormat
      ? new ListFormat(intlLocales(language), { type: 'unit', style: 'short' })
      : null;
    return (parts) => {
      const words = (['days', 'hours', 'minutes'] as const)
        .filter((key) => parts[key] > 0)
        .map((key) => units[key].format(parts[key]));
      return list ? list.format(words) : words.join(', ');
    };
  } catch {
    return null;
  }
}

/** How a countdown, or a count-up from a finished event, counts, as the card's options set it. */
export interface CountdownOptions {
  /** Count every date other than today in days, "in 1 day" for tomorrow, never months or years. */
  exactDays?: boolean;
  /**
   * Count down only to starts within this many calendar days, and up only from ends within as
   * many; undefined is no limit.
   */
  maxDays?: number;
}

/**
 * Generates a localized countdown string for an event
 * Future dates use natural relative units measured between local calendar dates.
 * Only starts later today use clock units.
 *
 * With `exactDays`, every date after today is worded by `Intl` in days, tomorrow included:
 * "in 1 day" rather than "tomorrow", as an option that counts in days promises. `Intl` is the
 * formatter that already writes "tomorrow" and a wait of hours, rather than Day.js's natural
 * units, which word "in N days" differently from `Intl` in about half the card's languages;
 * switching formatter at the point Day.js would say "in a month" would change the wording
 * mid-count. Starts later today keep their clock units either way.
 *
 * `maxDays` is measured in calendar dates, as the count is, so it moves at midnight and never
 * with the time of day: `0` is today's starts alone, `7` a week ahead.
 *
 * @param event Calendar event to generate countdown for
 * @param language Language to use
 * @param options How the countdown counts
 * @returns Countdown string or null if event is past or empty day, or beyond `maxDays`
 */
export function getCountdownString(
  event: Types.CalendarEventData,
  language: string = 'en',
  options: CountdownOptions = {},
): string | null {
  if (event._isEmptyDay || !event.start) return null;

  const now = new Date();
  const startDate = event.start.dateTime
    ? Zone.parse(event.start.dateTime)
    : event.start.date
      ? parseAllDayDate(event.start.date)
      : null;

  if (!startDate || startDate <= now) return null;

  const days = getCalendarDayDiff(now, startDate);
  if (options.maxDays !== undefined && days > options.maxDays) return null;

  if (days >= 1 && options.exactDays) {
    return getRelativeUnitString(days, 'day', language, 'always');
  }

  if (days === 1) {
    return getRelativeUnitString(1, 'day', language);
  }

  if (days > 1) {
    // Anchor both dates so clock time cannot change Day.js's natural unit selection.
    const startOfToday = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
    const startOfEventDay = Zone.at(
      Zone.year(startDate),
      Zone.month(startDate),
      Zone.date(startDate),
    );
    return getRelativeTimeString(startOfEventDay, language, startOfToday);
  }

  // Keep Day.js's short phrases, but never let a long wait today round into "a day".
  const hours = Math.round((startDate.getTime() - now.getTime()) / 3600000);
  return hours >= 2
    ? getRelativeUnitString(hours, 'hour', language)
    : getRelativeTimeString(startDate, language, now);
}

/**
 * "Day 2 of 3": which day of a multi-day event a row stands for, in the card's language.
 *
 * The numbers are written as digits, as the date column writes its day: no card language
 * writes its own. `Intl` has nothing to offer for the words, since it names the field "day"
 * alone and no "of", so they are the card's `dayOfEvent` string.
 *
 * @param day Which day, counted from 1
 * @param days How many days the event runs
 * @param language Language code
 * @returns The counter's text
 */
export function formatDayOfEvent(day: number, days: number, language: string): string {
  return Localize.getTranslations(language)
    .dayOfEvent.replace('{day}', () => String(day))
    .replace('{days}', () => String(days));
}

/**
 * What a count-up reads from a finished event, at an instant: its end, and how many local dates
 * have passed since its last moment. Null where the event has not ended or its end cannot be
 * read.
 *
 * The end instant itself takes up no time, as the day counter counts it, so an event ending at
 * 0:00 is the day before's: at 0:05 it reads "yesterday", as at 23:50 an event starting at 0:10
 * reads "tomorrow". An event with no duration is its own last moment. An all-day event's end
 * date is exclusive, so its last moment falls on the date before.
 *
 * "Ended" is `isEventPast`'s, so a row counts up when it is drawn as past: a timed event once its
 * end instant has gone by, an all-day one from the date after its last. One that is over earlier,
 * by its calendar's `allday_expires_at`, counts nothing that day: it is counted in dates.
 *
 * @param event Calendar event
 * @param now The instant to read it at
 * @returns The end and the days since the last moment, or null
 */
function countUpSpan(
  event: Types.CalendarEventData,
  now: Date,
): { end: Date; days: number } | null {
  if (event.end?.dateTime) {
    const end = Zone.parse(event.end.dateTime);
    const start = event.start?.dateTime ? Zone.parse(event.start.dateTime) : end;
    const last = end.getTime() > start.getTime() ? new Date(end.getTime() - 1) : end;
    // Written positively: an unreadable end compares false both ways, and must not count.
    if (!(now.getTime() > end.getTime())) return null;
    return { end, days: getCalendarDayDiff(last, now) };
  }

  if (event.end?.date) {
    const last = parseAllDayDate(event.end.date);
    Zone.setDate(last, Zone.date(last) - 1);
    const days = getCalendarDayDiff(last, now);
    return days >= 1 ? { end: parseAllDayDate(event.end.date), days } : null;
  }

  return null;
}

/**
 * Generates a localized count-up string for a finished event: how long ago it ended, the
 * countdown read backward ("40 minutes ago", "yesterday", "13 days ago").
 *
 * The same rules as `getCountdownString`, measured from the event's end. An event that ended
 * earlier today counts in clock units, Day.js's short phrases under two hours and `Intl`'s
 * hours from there, so a long wait never rounds into "a day ago". The date before today is
 * `Intl`'s word for it, "yesterday", and earlier dates read in Day.js's natural units between
 * calendar dates, "13 days ago" or "a month ago". With `exactDays` every earlier date reads in
 * days, "1 day ago" included; `maxDays` keeps count-ups to events that ended within that many
 * calendar days, `0` to today's.
 *
 * Every word is the browser's or Day.js's, as the countdown's are, so no card string is
 * needed: Day.js's locales carry their "ago" forms beside their "in" ones.
 *
 * @param event Calendar event to count up from
 * @param language Language to use
 * @param options How the count reads, as for the countdown
 * @returns Count-up string, or null for an event that has not ended, an empty day, or one
 *   beyond `maxDays`
 */
export function getCountUpString(
  event: Types.CalendarEventData,
  language: string = 'en',
  options: CountdownOptions = {},
): string | null {
  if (event._isEmptyDay) return null;

  const now = new Date();
  const span = countUpSpan(event, now);
  if (!span) return null;

  const { days } = span;
  if (options.maxDays !== undefined && days > options.maxDays) return null;

  if (days >= 1 && options.exactDays) {
    return getRelativeUnitString(-days, 'day', language, 'always');
  }

  if (days === 1) {
    return getRelativeUnitString(-1, 'day', language, 'auto');
  }

  if (days > 1) {
    // Anchor both dates so clock time cannot change Day.js's natural unit selection.
    const startOfToday = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
    const startOfLastDay = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) - days);
    return getRelativeTimeString(startOfLastDay, language, startOfToday);
  }

  const hours = Math.round((now.getTime() - span.end.getTime()) / 3600000);
  return hours >= 2
    ? getRelativeUnitString(-hours, 'hour', language)
    : getRelativeTimeString(span.end, language, now);
}

/**
 * Whether a finished event's count-up reads in clock units: a timed event whose last moment
 * fell earlier today. Such a count-up changes by the minute; every other one counts dates and
 * changes only at midnight.
 *
 * @param event Calendar event
 * @param now The instant to read it at
 * @returns True for a count-up in minutes or hours
 */
export function countsUpTheClock(event: Types.CalendarEventData, now: Date = new Date()): boolean {
  if (!event.start?.dateTime) return false;
  return countUpSpan(event, now)?.days === 0;
}

/**
 * Compiled `remove_location_country` patterns, including the ones that failed to compile.
 *
 * The option is free text in the editor and unvalidated in YAML, so the expression it
 * holds may not be a valid regular expression at all. Compiling is therefore attempted
 * once per distinct pattern and the outcome remembered — a `null` entry marks a pattern
 * known to be broken. Without the cache a malformed pattern would warn once per event per
 * render; with it, the warning is emitted once and the failed compile is not retried.
 */
const countryPatternCache = new Map<string, RegExp | null>();

/**
 * Compiles a country-removal pattern, tolerating an invalid one.
 *
 * @param removeCountry - User-supplied pattern
 * @returns The compiled expression, or `null` when it is not a valid regular expression
 */
function compileCountryPattern(removeCountry: string): RegExp | null {
  if (countryPatternCache.has(removeCountry)) return countryPatternCache.get(removeCountry) ?? null;

  let compiled: RegExp | null = null;

  try {
    compiled = new RegExp(`(${removeCountry})\\s*$`, 'i');
  } catch {
    Logger.warn(
      `Ignoring "remove_location_country": ${JSON.stringify(removeCountry)} is not a valid ` +
        `regular expression. Locations are shown unchanged.`,
    );
  }

  countryPatternCache.set(removeCountry, compiled);

  return compiled;
}

/**
 * Format location string, optionally removing country code
 *
 * @param location - Location string to format
 * @param removeCountry - Boolean (true/false) or string pattern of countries to remove
 * @returns Formatted location string
 */
export function formatLocation(location: string, removeCountry: boolean | string = true): string {
  if (!location) return '';
  if (removeCountry === false) return location;

  const locationText = location.trim();

  if (typeof removeCountry === 'string' && removeCountry !== 'true') {
    const pattern = compileCountryPattern(removeCountry);

    // A pattern that does not compile leaves the location alone. Falling through to the
    // built-in country list instead would strip a country the user never asked about.
    if (pattern === null) return locationText;

    return locationText.replace(pattern, '').replace(/,?\s*$/, '');
  }

  for (const country of Constants.COUNTRY_NAMES) {
    if (locationText.endsWith(country)) {
      return locationText.slice(0, locationText.length - country.length).replace(/,?\s*$/, '');
    }
  }

  return locationText;
}

/** The location row's icon when nothing else applies. */
export const LOCATION_ICON = 'mdi:map-marker-outline';

/** The location row's icon for a recognized Microsoft Teams meeting. */
export const TEAMS_LOCATION_ICON = 'mdi:microsoft-teams';

/**
 * The shapes a Teams meeting's location text takes.
 *
 * Two alternatives, because calendars store one of two things. Most write a phrase, and
 * Teams **localizes** it — `Microsoft Teams-Besprechung` in German, `Réunion Microsoft
 * Teams` in French, `Reunión de Microsoft Teams` in Spanish, `Microsoft Teams-vergadering`
 * in Dutch, `Riunione di Microsoft Teams` in Italian. The words around it are translated
 * and reordered; the brand name is not. Matching `Microsoft Teams` alone therefore covers
 * every one of them, where matching the full English phrase covers only English. `\s+`
 * rather than a literal space because some clients emit a non-breaking one, which `\s`
 * includes. Substring rather than anchored, which also handles the hybrid form Outlook
 * writes for a room booked alongside a call: `Conference Room A; Microsoft Teams Meeting`.
 *
 * Others store the join URL instead — Google Calendar mirrors of a Teams event, CalDAV
 * bridges, some sync tools. `teams.microsoft.com` is the commercial host; `.us` is the US
 * government clouds and `teams.live.com` is the consumer product, added because they are
 * the same product's other front doors and cannot appear in a location that is not a Teams
 * call.
 *
 * 🚨 Known gap, stated rather than papered over: a CJK tenant may render the vendor name
 * in local script — Microsoft is commonly `微软` in Chinese — and no primary source was
 * found either way. Such a calendar falls back to the plain marker, which is the pre-4.1
 * behavior rather than a wrong icon, and its URL form still matches. `location_icon` sets
 * it right on any calendar this misses.
 */
const TEAMS_LOCATION = /microsoft\s+teams|teams\.microsoft\.(?:com|us)|teams\.live\.com/i;

/**
 * Is this location text a Microsoft Teams meeting?
 *
 * @param location - Location text as the card displays it
 * @returns True when the text names a Teams meeting or carries a Teams join URL
 */
export function isTeamsLocation(location: string): boolean {
  return Boolean(location) && TEAMS_LOCATION.test(location);
}

/**
 * The icon the location row draws.
 *
 * Only Teams is detected, and the reason is checkable rather than a matter of taste:
 * **Material Design Icons ships a brand icon for it and for no competitor.** Of
 * `microsoft-teams`, `zoom`, `google-meet` and `webex`, only the first exists in MDI's
 * 7,447 icons — so Zoom and Meet could not be given a logo here even if they were
 * detected. `location_icon` is the answer for everyone else, including anyone who has
 * installed an icon pack of their own.
 *
 * (`mdi:microsoft-teams` carries MDI's `deprecated` flag, along with every one of its 259
 * brand icons. It still ships and still renders; should a future MDI drop it, this
 * constant is the single place to change and `location_icon` already overrides it.)
 *
 * @param location - Location text as the card displays it
 * @param configured - This calendar's `location_icon`, where it names one
 * @returns The icon to render beside the location
 */
export function resolveLocationIcon(location: string, configured?: string): string {
  // An explicit choice wins over the detection, which is also how the detection is turned
  // off: `location_icon: mdi:map-marker-outline` restores the plain marker, so opting out
  // needs no second key.
  if (configured) return configured;

  return isTeamsLocation(location) ? TEAMS_LOCATION_ICON : LOCATION_ICON;
}

/** What makes a `<` open markup: an ASCII letter (branch 2), `/` (branch 3), `!` or `?` (4). */
const OPENS_MARKUP = /^[a-zA-Z/!?]$/;

/**
 * Remove what counts as markup in an event description (#576, #581).
 *
 * The predecessor was `/<[^>]*>/g` — a `<`, anything that is not a `>`, then a `>` — which
 * has no idea what a tag is. Any description pairing a `<` with a later `>` lost everything
 * between them, so `alert if temp < 5 and pressure > 3 END` rendered as `alert if temp 3
 * END` on a real card. Requiring the character after the opening `<` to be one that starts
 * something is what separates prose from markup, and the rule is the HTML tokenizer's own:
 * an ASCII letter opens a tag, `/` an end tag, `!` and `?` a markup declaration, and
 * **anything else makes the `<` ordinary text**. A space, a digit or a hyphen therefore
 * open nothing, which is every shape #576 reported.
 *
 * Four branches, one tokenizer state each, tried in this order at every `<`, and **the order
 * is load-bearing**:
 *
 * 1. A comment, `<!--`. `<!-->` and `<!--->` are complete *empty* comments, which is why the
 *    short forms are tried first; anything else runs to the first `-->` after the opener.
 *    This branch has to come first overall, because a comment may span a `>` and branch 4
 *    would otherwise stop at it. A `<!--` with no `-->` after it is not a comment, and
 *    branch 4 reads it as a declaration instead.
 * 2. A start tag: `<` and an ASCII letter, to the next `>`. The rule #576 turned on.
 * 3. An end tag, `</` to the next `>`, and everything the tokenizer does when one has no
 *    name. `</p>` is an end tag, `</>` emits nothing at all, and `</ p>`, `<//p>` and
 *    `</3 … >` are *bogus comments*. All three outcomes run to the same `>`, so one rule
 *    covers them — spelling them apart in the pattern this replaced yielded the identical
 *    language, measured exhaustively over 111,110 strings from a markup-dense alphabet
 *    rather than argued.
 * 4. A markup declaration or a processing instruction, `<!` or `<?` to the next `>`:
 *    `<!DOCTYPE html>`, `<?xml … ?>`, `<![CDATA[…]]>`, and the parse errors the spec also
 *    turns into bogus comments (`<!>`, `<! x >`).
 *
 * Markup is removed whole and the scan resumes after it, so a `<` inside a comment or a tag
 * starts nothing. A `<` that no branch takes is text, and the scan moves on to the next one.
 *
 * The error-recovery halves of branches 3 and 4 are what #581 is about, and #579 had
 * neither: in a 77-input differential against headless Chromium, released v4.0.0 agreed on
 * 58, the pattern that shipped in #579 on 50, and this one on 71 — closing **21 shapes that
 * both a browser and v4.0.0 removed** (`<!-->`, `<![CDATA[…]]>`, `<//p>`, `</ b >`, `<!>`,
 * `</>`, `</élan>` and the rest) while keeping all 13 rows #576 fixed, and regressing
 * neither. Say "approximates the tokenizer", not "is the tokenizer", when reasoning about
 * the next edge case.
 *
 * 🚨 **This is a scanner because the regex it replaced took quadratic time, on text anyone
 * who can write to a calendar controls.** The same four branches used to be the pattern
 * `/<!--(?:-?>|[\s\S]*?-->)|<[a-zA-Z][^>]*>|<\/[^>]*>|<[!?][^>]*>/g`. On markup that never
 * closes, every `<` that opens something sent `[^>]*` to the end of the description looking
 * for a `>` that is not there, and the engine then tried again one character later. The
 * pattern alone took 1.8 s on 120 KB of `<a ` repeated, 7.2 s on 240 KB, and 10.7 s on
 * 240 KB of `</`, all on Node 24 and all holding the thread, on every render of every row
 * showing the description. A shared calendar, an
 * invitation or a subscribed feed can deliver that, and no stricter pattern avoids it
 * without changing what is removed.
 *
 * The scanner removes exactly what that pattern removed, character for character —
 * `tests/strip-html-tags.test.ts` keeps the pattern as its oracle and compares the two — and
 * stays linear by never looking for something that is not there. It asks once, up front,
 * where the last `>` and the last `-->` are. A branch whose closer would have to lie beyond
 * them fails without reading anything, and every search for a closer it does start succeeds
 * inside the markup it then removes; the search for the next `<` resumes where the last one
 * stopped. So no stretch of the text is read more than a fixed number of times, however the
 * markup in it is arranged.
 *
 * 🚨 **The scanner is the only thing removing tags in production, so it is not optional and
 * it cannot be narrowed casually.** The `<textarea>` round-trip in `stripHtmlTags` decodes
 * entities and nothing else: `textarea` content is RCDATA, so a real browser treats
 * `<p>x</p>` written into it as literal text. Measured rather than read off the spec — in
 * headless Chromium, `textarea.innerHTML = '<p>Paragraph</p>'` reads back verbatim while
 * `&nbsp;` decodes.
 *
 * That matters because **happy-dom parses the same assignment as HTML**, so it strips tags
 * the browser would keep, and the test environment silently stands in for this scanner.
 * Bypassing it outright leaves every other test file green. `tests/strip-html-tags.test.ts`
 * runs the browser's answer explicitly for that reason, and it is the only place any of this
 * can be seen.
 *
 * Branch 1 exists because of exactly that gap. `<!--` fails the letter test, so branch 2
 * alone would have left every comment on screen in production while every gate stayed green
 * — headless Chromium renders `Before <!-- a comment --> After` unchanged through the
 * textarea. Branch 4 buys the same protection for `<!DOCTYPE html>` and for processing
 * instructions, which matters for the Exchange calendars that deliver a whole HTML document
 * as the description.
 *
 * Three knowing limits, all measured in the same run:
 *
 * - **Unterminated markup is left alone.** `Before <b bold After`, `Before <!-- never
 *   closed` and `a </3 b` all reach the end of the string without a `>`, and a browser
 *   discards everything from the `<` onwards. Keeping it is the deliberate side: a `<` that
 *   ate the whole rest of a description would be far worse than a stray `<b` on screen.
 * - **A `>` inside a quoted attribute value ends the markup.** `<a title="a>b">link</a>`
 *   leaves `b">link`. A scanner could track quote state where the pattern could not, but
 *   that would change what is removed; the limit predates v4 and #581 rules it out of scope.
 * - **Prose that genuinely looks like markup is flattened.** `if a<b and c>d` renders as
 *   `if ad`, and the broken-heart emoticon does the same when a `>` follows it later in the
 *   description — `feeling </3 and >:( today` renders as `feeling :( today`. Neither is a
 *   shortcut: both are what a browser does with the same text, and both are what released
 *   v4.0.0 did. `<3` is unaffected, because `3` opens nothing.
 *
 * 🚨 **This is not a sanitizer, and it does not need to be.** CodeQL's
 * js/incomplete-multi-character-sanitization flagged the pattern this replaced, and the alert
 * was dismissed as a false positive on that basis; the reasoning outlives the pattern. The
 * query is right that one pass can leave a `<script` behind — `a <<script>script> b` does,
 * from this scanner exactly as from the pattern, and so does a browser. It is wrong that
 * this matters. The `<textarea>` step decodes `&lt;script&gt;` straight back into `<script>`
 * on purpose, so the output is plain text by contract and nothing removed here could make
 * it safe to parse as HTML. Nothing parses it: the textarea is RCDATA, and the card draws the
 * output only through Lit bindings. Text goes through a text binding, a row's description in
 * `renderEventContent` among them. An address reaches an `href` attribute binding, in
 * `renderLinkedText` and in the event popover, and only as an `http` or `https` address: an
 * anchor's `href` once `safeHref`'s scheme allowlist has let it through, an address in the
 * text as `BARE_URL` matches it (both in `links.ts`). The output also fills an event action's
 * fields (`eventFields`), which the card hands to Home Assistant as data and never draws.
 *
 * Do not make the output "safer" by scanning until nothing changes, which is the fix the
 * query asks for. It turns `a <<b>b> c` into `a  c`, where a browser shows `a <b> c`. If a
 * description is ever rendered as HTML, it needs a real sanitizer at that sink rather than a
 * stricter scan here. `tests/strip-html-tags.test.ts` pins the plain-text contract,
 * `tests/list-dom.test.ts` the text binding and `tests/links.test.ts` the allowlist; each goes
 * red under the change it guards against.
 *
 * Exported so `tests/strip-html-tags.test.ts` can compare it with the pattern it replaced.
 *
 * @param text - Raw text as the calendar delivered it
 * @returns The same text with its markup removed, character references still encoded
 */
export function removeMarkup(text: string): string {
  // Where the last `>` and the last `-->` are. A closer that would have to lie beyond them is
  // missing, and `find` answers that without reading anything; any search it starts succeeds.
  const lastClose = text.lastIndexOf('>');
  const lastCommentClose = text.lastIndexOf('-->');
  const find = (closer: string, last: number, from: number): number =>
    last < from ? -1 : text.indexOf(closer, from);

  // Where the markup that opens at `at` ends, or -1 where that `<` opens nothing.
  const markupEnd = (at: number): number => {
    // 1. A comment. A `<!--` with no `-->` after it falls through to branch 4.
    if (text.startsWith('<!--', at)) {
      if (text.charAt(at + 4) === '>') return at + 5;
      if (text.startsWith('->', at + 4)) return at + 6;
      const close = find('-->', lastCommentClose, at + 4);
      if (close !== -1) return close + 3;
    }
    // 2. A start tag, 3. an end tag, 4. a declaration or processing instruction.
    if (OPENS_MARKUP.test(text.charAt(at + 1))) {
      const close = find('>', lastClose, at + 2);
      if (close !== -1) return close + 1;
    }
    return -1;
  };

  let kept = '';
  let copied = 0;
  for (let at = text.indexOf('<'); at !== -1;) {
    const end = markupEnd(at);
    if (end === -1) {
      at = text.indexOf('<', at + 1);
    } else {
      kept += text.slice(copied, at);
      copied = end;
      at = text.indexOf('<', end);
    }
  }
  return kept + text.slice(copied);
}

/** An `&` that begins no character reference: none with its semicolon follows. */
const BARE_AMPERSAND = /&(?!(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);)/gi;

/**
 * Strip HTML tags and decode HTML entities from a string, returning plain text
 *
 * Only a reference with its semicolon is decoded. A browser also decodes some hundred names
 * without one, `&copy` and `&reg` among them, and in text even before a `=`, so an address with
 * `?id=2&copy=1` read `?id=2©=1` and opened another page.
 *
 * @param text - Raw text as the calendar delivered it
 * @returns The same text with markup removed and character references decoded
 */
export function stripHtmlTags(text: string): string {
  if (!text) return '';
  const textarea = document.createElement('textarea');
  textarea.innerHTML = removeMarkup(text).replace(BARE_AMPERSAND, '&amp;');
  return textarea.value.trim();
}

/**
 * Capitalize the first letter of a string
 *
 * @param text String to capitalize
 * @returns String with first letter capitalized
 */
export function capitalizeFirstLetter(text: string): string {
  if (!text || text.length === 0) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Capitalize a time line's first letter, unless the line opens on a 12-hour reading whose day
 * period comes first: that period is written as `Intl` writes it, "du. 10:30" in Hungarian, as it
 * is anywhere else in the line.
 *
 * @param text The line
 * @returns The line, capitalized where it opens on a word
 */
export function capitalizeLine(text: string): string {
  const reading = clockReading12h();
  reading.lastIndex = 0;
  const opens = reading.exec(text)?.index === 0;
  reading.lastIndex = 0;
  return opens ? text : capitalizeFirstLetter(text);
}

//-----------------------------------------------------------------------------
// CORE FORMATTING UTILITY
//-----------------------------------------------------------------------------

/**
 * The card's week: which days are the weekend and which day it starts on, from Home
 * Assistant's country, language and first weekday. Resolved in `utils/week.ts`, which the
 * editor and the to-dos' kit read too, so every surface asks the one resolver.
 */
export {
  getFirstDayOfWeek,
  getWeekendDays,
  isWeekendDate,
  WEEKEND_BY_COUNTRY,
  type WeekHome,
} from './week';

/**
 * The parts of `hass` the week is resolved from, as the card's callers name them: Home
 * Assistant's own type, which satisfies `week.ts` › `WeekHome`.
 */
export type WeekendSource = Pick<Types.Hass, 'config' | 'locale'>;

/**
 * A 12-hour time's day period as a language writes it, and where it goes.
 *
 * Taken from `Intl` for the reading's own hour, in the card's language: `9:05 م` in Arabic,
 * `9:05 em` in Swedish, `du. 9:05` in Hungarian, `午前11:00` in Japanese. A language whose period
 * `Intl` writes as AM and PM in any spelling, `a. m.`, `am` or `AM`, keeps the card's own AM and
 * PM instead, as does one the browser has no data for. So does Grid's hour axis in every
 * language: some of these periods are wider than the room `view.ts` reserves for the axis before
 * it knows the language (`GRID_MAX_CONTENT_AXIS_PX`).
 *
 * The hour, rather than one morning and one evening, because some languages name more than two
 * periods: WebKit's Chinese writes 晚上 at nine in the evening and 下午 at one in the afternoon.
 */
interface DayPeriod {
  /** The period, as `Intl` writes it. */
  period: string;
  /** Whether it is written before the hour. */
  before: boolean;
  /** What stands between it and the time: a space, or nothing. */
  gap: string;
}

const dayPeriodCache = intlCache<string, DayPeriod | null>();

/** A period `Intl` writes as AM or PM, in any case, spacing or punctuation. */
const LATIN_MERIDIEM = /^[ap]m$/i;

/**
 * Every period {@link withDayPeriod} has written before the hour and after it, so
 * `isolateClockReadings` can find a reading in any language the card has drawn. Seeded with the
 * periods Japanese, Korean and Chinese write in every engine.
 */
const writtenPeriods = {
  before: new Set(['午前', '午後', '上午', '下午', '오전', '오후']),
  after: new Set<string>(),
};

/**
 * The day period a language writes a 12-hour time at an hour with, taken from `Intl`, or null
 * where the card writes AM and PM. Only the words and their side come from `Intl`; the digits,
 * their padding and the colon stay the card's own.
 *
 * @param language Card language code
 * @param hour The reading's hour, 0 to 23
 * @returns Its day period, or null
 */
function nativeDayPeriod(language: string | undefined, hour: number): DayPeriod | null {
  const code = language?.toLowerCase();
  if (!code) return null;
  const key = `${code} ${hour}`;
  const cached = dayPeriodCache.get(key);
  if (cached !== undefined) return cached;

  let found: DayPeriod | null = null;
  try {
    const parts = new Intl.DateTimeFormat(
      intlLocales(code),
      Zone.intl({ hour: 'numeric', minute: '2-digit', hour12: true }),
    ).formatToParts(Zone.at(2000, 0, 1, hour, 5));
    const periodAt = parts.findIndex((part) => part.type === 'dayPeriod');
    const hourAt = parts.findIndex((part) => part.type === 'hour');
    const period = parts[periodAt]?.value.trim();
    if (period && hourAt !== -1 && !LATIN_MERIDIEM.test(period.replace(/[\s.]/g, ''))) {
      const between = parts.slice(Math.min(periodAt, hourAt) + 1, Math.max(periodAt, hourAt));
      // A space of any width is the card's plain one, as after AM and PM.
      const gap = between.some((part) => /\s/.test(part.value)) ? ' ' : '';
      found = { period, before: periodAt < hourAt, gap };
    }
  } catch {
    // A tag `Intl` rejects writes AM and PM, as a language without data does.
  }
  dayPeriodCache.set(key, found);
  return found;
}

/**
 * Put a 12-hour time and its day period together the way a language writes them: `11:00 AM`,
 * `11:00 م` in Arabic, or `午前11:00` in Japanese.
 *
 * @param time The digits, as the card writes them
 * @param hour The reading's hour, 0 to 23
 * @param language Card language code; AM and PM without one
 * @returns The reading
 */
function withDayPeriod(time: string, hour: number, language?: string): string {
  const native = nativeDayPeriod(language, hour);
  if (!native) return `${time} ${hour >= 12 ? 'PM' : 'AM'}`;
  const { period, before, gap } = native;
  const side = before ? writtenPeriods.before : writtenPeriods.after;
  if (!side.has(period)) {
    side.add(period);
    readingPattern = undefined;
  }
  return before ? `${period}${gap}${time}` : `${time}${gap}${period}`;
}

/**
 * Format a time with the configured hour style.
 *
 * @param date Date to format
 * @param use24h Whether to use 24-hour time
 * @param twoDigitHours Whether to pad hours to two digits
 * @param language Card language code, for the day period of a 12-hour time
 *   (`nativeDayPeriod`); AM and PM without one
 * @returns Formatted time string
 */
export function formatTime(
  date: Date,
  use24h = true,
  twoDigitHours = false,
  language?: string,
): string {
  const hour = Zone.hours(date);
  const minutes = Zone.minutes(date);

  if (!use24h) {
    const hours = hour % 12 || 12;
    return withDayPeriod(`${twoDigitHours ? pad(hours) : hours}:${pad(minutes)}`, hour, language);
  }

  return `${twoDigitHours ? pad(hour) : hour}:${pad(minutes)}`;
}

let readingPattern: RegExp | undefined;

/**
 * A 12-hour clock reading as the card writes one: "9:41 AM" and "09:41 PM" from `formatTime`,
 * and the grid axis's hour-only "9 AM", or with a language's own day period
 * (`nativeDayPeriod`), before the time ("午前9:41", "오후 9:41", "du. 9:41") or after it
 * ("9:41 م", "9:41 em"). A day period is matched only with its minutes, and only where no letter
 * follows it, so a word such as "em" elsewhere in a line is not taken for one. The 24-hour form
 * has no letter in it and is deliberately not matched. No translation writes AM or PM beside a
 * time, so nothing else in a time row can match.
 *
 * Built from the periods `formatTime` has written so far, since which a language writes depends
 * on the browser's `Intl`.
 *
 * @returns The pattern, global
 */
function clockReading12h(): RegExp {
  if (readingPattern) return readingPattern;
  const alternatives = (periods: Set<string>) =>
    [...periods]
      .sort((a, b) => b.length - a.length)
      .map((period) => period.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
  const before = alternatives(writtenPeriods.before);
  const after = alternatives(writtenPeriods.after);
  readingPattern = new RegExp(
    [
      `(?:${before})\\s?\\d{1,2}:\\d{2}`,
      ...(after ? [`\\d{1,2}:\\d{2}\\s?(?:${after})(?![\\p{L}\\p{M}])`] : []),
      '\\d{1,2}(?::\\d{2})? [AP]M',
    ].join('|'),
    'gu',
  );
  return readingPattern;
}

/** Letters the bidi algorithm reads right to left: Hebrew through NKo, and the presentation forms. */
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;

/**
 * The direction of the last letter before a clock reading, skipping the day period of any reading
 * before it, which a 24-hour clock would not have written. Null where no letter precedes it, as
 * at the start of a range.
 *
 * @param text Time text up to the reading
 * @returns The direction of that letter, or null
 */
function directionBefore(text: string): 'ltr' | 'rtl' | null {
  const chars = [...text.replace(clockReading12h(), '')];
  for (let i = chars.length - 1; i >= 0; i--) {
    if (RTL_LETTER.test(chars[i])) return 'rtl';
    if (/\p{L}/u.test(chars[i])) return 'ltr';
  }
  return null;
}

/**
 * Lay out each 12-hour clock reading in `text` the way the bidi algorithm lays out a 24-hour
 * one, with its meridiem kept beside its digits.
 *
 * A 24-hour reading is a European number: digits, a colon and a dash, none of them a strong
 * letter. A right-to-left line orders a range of them start first, from the right, and a number
 * after a left-to-right word joins that word's run ("ends tomorrow at 0:30"). AM and PM are
 * strong left-to-right letters, so the algorithm grouped the first reading's meridiem with the
 * dash and the whole second reading instead of with its own digits: "AM - 12:30 PM 11:30".
 *
 * Each reading therefore becomes what a number already is, case by case:
 *
 *   - after a left-to-right letter it is left as it is. A number there turns left-to-right
 *     itself, so the reading is one run with the word before it, as the 24-hour one is. A reading
 *     whose day period is a right-to-left letter is the exception, and is isolated.
 *   - anywhere else it is wrapped in FIRST STRONG ISOLATE and POP DIRECTIONAL ISOLATE, which
 *     keeps it whole and neutral to the text around it, as a number is there.
 *   - after a right-to-left letter the isolate is followed by a RIGHT-TO-LEFT MARK, because a
 *     number there counts as right-to-left for the text after it. An isolate alone counts as
 *     neutral and, in a left-to-right card, moved to the far side of the Hebrew run it ends.
 *
 * Isolating every reading instead is simpler and wrong in one place a right-to-left card already
 * got right: "Ends tomorrow at 12:30 AM" in an English card, where a neutral reading at the end
 * of the line goes to its far end, "12:30 AM Ends tomorrow at".
 *
 * Characters rather than elements, so the time stays one text node: Chromium places the text
 * after a node boundary up to 2/64 px differently, which would move every left-to-right row
 * with a range, while these invisible format characters move nothing in any of the three
 * engines. The text a reader copies carries them, as the grid's accessible names already do
 * (grid-accessibility.ts).
 *
 * For drawn text only: the time row, the grid axis, and every to-do time drawn (`todos.js` has it
 * through its kit, `todos/text.ts` › `laidOut`). The formatter's own strings stay plain, so every
 * caller that compares or announces them is unaffected.
 *
 * The space inside each reading also becomes a NO-BREAK SPACE, so a reading never wraps between
 * its digits and its meridiem ("12:30 / PM") in either direction. Here rather than in
 * `formatTime` for the same reason: only drawn text can wrap. Roboto draws it at the space's
 * own width, so a line that did not break there is laid out as it was.
 *
 * @param text Time text as the formatter wrote it
 * @param before Text drawn before `text` in the same line, for a droppable end time drawn as an
 *   element of its own
 * @returns The text, with its 12-hour readings laid out; unchanged where it has none
 */
export function isolateClockReadings(text: string, before = ''): string {
  return text.replace(clockReading12h(), (reading: string, index: number) => {
    const whole = reading.replace(/\s/, '\u00a0');
    const context = directionBefore(before + text.slice(0, index));
    // A reading whose day period is a right-to-left letter (Arabic's ص) is a right-to-left run
    // of its own, which a left-to-right word before it cannot carry: isolated, it keeps its
    // period beside its digits.
    if (context === 'ltr' && !RTL_LETTER.test(reading)) return whole;
    return `\u2068${whole}\u2069${context === 'rtl' ? '\u200f' : ''}`;
  });
}

/**
 * Resolve the configured clock convention the same way everywhere times are drawn.
 *
 * @param config Card configuration
 * @param hass Home Assistant instance, for the user's time-format preference
 * @returns `true` for 24-hour output
 */
export function resolveTimeFormat24h(config: Types.Config, hass?: Types.Hass | null): boolean {
  if (config.time_24h === true) return true;
  if (config.time_24h === false) return false;
  return Helpers.getTimeFormat24h(hass?.locale, false);
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * Calculate ISO week number for a date
 *
 * Reads the local calendar date, then performs every step in UTC. Taking a
 * difference in absolute milliseconds between two dates built with local methods
 * drifts by the DST offset whenever a transition falls between them, which tips
 * the final `Math.ceil` by a whole week for roughly one date in seven. The drift
 * is negative north of the equator and positive south of it, so this rounded up
 * only where Jan 1 falls inside DST — correct in Europe and the Americas while
 * wrong in Australia, New Zealand and Chile. UTC has no transitions, so building
 * the dates there removes the failure mode rather than compensating for it.
 *
 * @param date Date to calculate week number for
 * @returns ISO week number (1-53)
 */
export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(Zone.year(date), Zone.month(date), Zone.date(date)));

  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));

  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);

  return Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
}

/**
 * Calculate a simple week number using the configured first day of week.
 *
 * Built in UTC for the reason given on {@link getISOWeekNumber}, with the
 * hemispheres reversed: this one floors rather than ceils, so it undercounted
 * where the DST drift is negative — wrong in Europe and the Americas, correct in
 * Australia and New Zealand. Between them the two functions were wrong almost
 * everywhere that observes DST.
 *
 * @param date Date to calculate from
 * @param firstDayOfWeek First day of the week, where 0 is Sunday
 * @returns Week number
 */
export function getSimpleWeekNumber(date: Date, firstDayOfWeek: number = 0): number {
  const d = Date.UTC(Zone.year(date), Zone.month(date), Zone.date(date));

  const startOfYear = Date.UTC(Zone.year(date), 0, 1);

  const days = Math.round((d - startOfYear) / (24 * 60 * 60 * 1000));

  const dayOfWeekOffset = (new Date(startOfYear).getUTCDay() - firstDayOfWeek + 7) % 7;

  return Math.ceil((days + dayOfWeekOffset + 1) / 7);
}

/**
 * Resolve which numbering method a week number is actually built with.
 *
 * `show_week_numbers` is `null` by default, and `null` means *hide the number*, not
 * *compute no number* — the week rule and the column view's week band both fire wherever
 * `EventsByDay.weekNumber` changes, so a number is still needed to say where the week
 * breaks. ISO is the fallback for that.
 *
 * Exported because that fallback has to be visible to callers who branch on the method.
 * {@link EventUtils.calculateWeekNumberWithMajorityRule} corrects ISO's Monday anchor for
 * a Sunday-start week, and gated that correction on the raw config value — which is not
 * the method in use whenever the value is `null`. The week rule then broke before Monday
 * on a card configured to start its week on Sunday, and only on a card that *hid* week
 * numbers, because turning them on took the same branch through a non-null value and
 * resolved it correctly (#621).
 *
 * @param method Configured week numbering method, or `null` to hide the number
 * @returns The method used to compute the number, which is never `null`
 */
export function resolveWeekNumberMethod(method: 'iso' | 'simple' | null): 'iso' | 'simple' {
  return method || 'iso';
}

/**
 * Get week number based on config settings
 *
 * @param date Date to get week number for
 * @param method Week numbering method (iso or simple)
 * @param firstDayOfWeek First day of week (0 = Sunday, 1 = Monday)
 * @returns Calculated week number
 */
export function getWeekNumber(
  date: Date,
  method: 'iso' | 'simple' | null,
  firstDayOfWeek: number,
): number | null {
  const effectiveMethod = resolveWeekNumberMethod(method);

  if (effectiveMethod === 'iso') {
    return getISOWeekNumber(date);
  }

  if (effectiveMethod === 'simple') {
    return getSimpleWeekNumber(date, firstDayOfWeek);
  }

  return null;
}

//-----------------------------------------------------------------------------
// SPECIALIZED EVENT FORMATTING HELPERS
//-----------------------------------------------------------------------------

/**
 * Whether two instants fall in the same minute, which is exactly when a range between them
 * would print one clock reading twice.
 *
 * Compared as minutes of epoch time rather than as formatted text, because the text can
 * repeat while the minute does not: when the clocks go back, 01:30 before the change and
 * 01:30 after it read the same an hour apart, and an event running between them is an hour
 * long rather than a moment. Every zone in use today is offset from UTC by a whole number
 * of minutes, so a minute of epoch time is a minute on the local clock.
 *
 * @param a First instant
 * @param b Second instant
 * @returns True when both fall in the same minute
 */
function isSameMinute(a: Date, b: Date): boolean {
  return Math.floor(a.getTime() / 60000) === Math.floor(b.getTime() / 60000);
}

/**
 * Build a single-day time string, and say which trailing part of it is droppable.
 *
 * `text` is the join of what it returns, which is the invariant keeping `end` honest: it is
 * a suffix by construction, so no caller has to search for a separator and none can cut in
 * the wrong place. See `EventTimeParts.end` for why only this shape has one.
 *
 * An event that starts and ends in the same minute shows its start time alone, whatever
 * `show_end_time` says (#625). A range there would read `9:41 - 9:41`, which says the start
 * time twice and nothing else. That is mostly an event with no duration at all, such as a
 * reminder; an event shorter than a minute that never leaves its first minute prints the
 * same doubled reading and is treated the same way.
 *
 * @param startDate Event start
 * @param endDate Event end
 * @param showEndTime Whether the end time is drawn at all
 * @param use24h Whether to format on a 24-hour clock
 * @param twoDigitHours Whether to pad the hour
 * @param language Card language code, for a 12-hour day period
 * @returns The time text, and its droppable end where it has one
 */
function formatSingleDayTime(
  startDate: Date,
  endDate: Date,
  showEndTime: boolean,
  use24h: boolean = true,
  twoDigitHours: boolean = false,
  language?: string,
): Pick<EventTimeParts, 'text' | 'end'> {
  const start = formatTime(startDate, use24h, twoDigitHours, language);

  if (!showEndTime || isSameMinute(startDate, endDate)) {
    return { text: start };
  }

  const end = ` - ${formatTime(endDate, use24h, twoDigitHours, language)}`;

  return { text: `${start}${end}`, end };
}

/**
 * A time as a language puts it in a sentence: `at` before it ("at 0:30"), or, where `at`
 * holds `{time}`, the time inside that template. Hungarian marks a time with a suffix rather
 * than a word before it, so its `at` is "{time}-kor" and the time reads "0:30-kor". Korean's
 * is "{time}" alone, since a time after a date takes no particle there, and its end phrases
 * write their own. Lithuanian and Chinese write a date and its time side by side, as CLDR
 * does, so theirs is "{time}" alone too. A language without the placeholder reads exactly as
 * it did before the template existed.
 *
 * @param translations Resolved translations for the language
 * @param time The clock reading, as `formatTime` writes it
 * @returns The time with the language's word or suffix for "at"
 */
function atTime(translations: Types.Translations, time: string): string {
  return translations.at.includes('{time}')
    ? translations.at.replace('{time}', () => time)
    : `${translations.at} ${time}`;
}

/**
 * "Ends today" or "ends tomorrow" with the end time in it. The time follows the phrase unless
 * the phrase marks its place with `{at}`: Hungarian puts a time before its verb, so its
 * `endsTomorrow` is "holnap {at} ér véget" and reads "holnap 0:30-kor ér véget". Korean
 * writes its particle onto the time there, "내일 {at}에 종료", which reads "내일 0:30에 종료". A
 * phrase without the placeholder reads exactly as it did before the placeholder existed.
 *
 * @param phrase `endsToday` or `endsTomorrow`
 * @param translations Resolved translations for the language
 * @param time The clock reading, as `formatTime` writes it
 * @returns The phrase with the end time in it
 */
export function endsAt(phrase: string, translations: Types.Translations, time: string): string {
  const at = atTime(translations, time);
  return phrase.includes('{at}') ? phrase.replace('{at}', () => at) : `${phrase} ${at}`;
}

/**
 * "Ends today" or "ends tomorrow" for an event with no end time to give, an all-day one: the
 * phrase without the word that holds its `{at}`, and without the space that went with it.
 * Whatever touches the placeholder with no space between belongs to the time and goes with
 * it: Korean writes its particle onto the time, "내일 {at}에 종료", and an all-day event reads
 * "내일 종료".
 *
 * Chinese writes no space between words, only around a time set into them, so between two
 * Chinese characters both spaces go with the time: "明天 {at} 结束" reads "明天结束".
 *
 * @param phrase `endsToday` or `endsTomorrow`
 * @returns The phrase as it reads with no time in it
 */
function endsWithoutTime(phrase: string): string {
  const word = /\S*\{at\}\S*/.exec(phrase);
  if (!word) return phrase;
  const before = phrase.slice(0, word.index).trim();
  const after = phrase.slice(word.index + word[0].length).trim();
  const gap = /\p{Script=Han}$/u.test(before) && /^\p{Script=Han}/u.test(after) ? '' : ' ';
  return `${before}${gap}${after}`.trim();
}

/**
 * A timed event's time text where it runs past the day it starts on: its start and its end,
 * named from today ("22:05, ends tomorrow at 1:35", "22:05 until Thursday, Nov 26 at 1:35"),
 * or only its end where it began before today and its start is not on screen.
 *
 * @param startDate Event start
 * @param endDate Event end
 * @param language Language code
 * @param translations Resolved translations for that language
 * @param use24h Whether to format on a 24-hour clock
 * @param twoDigitHours Whether to pad the hour
 * @param withStart Whether to write the start: true on the first day of a split event, where the
 *   row stands on the start's own day, false on a later one, which it is not the start of. Left
 *   out, it is written unless the event began before today
 * @returns The time text
 */
function formatMultiDayTime(
  startDate: Date,
  endDate: Date,
  language: string,
  translations: Types.Translations,
  use24h: boolean = true,
  twoDigitHours: boolean = false,
  withStart?: boolean,
): string {
  const now = new Date();
  const today = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
  const tomorrow = new Date(today);
  Zone.setDate(tomorrow, Zone.date(tomorrow) + 1);

  const formatTimeStr = (date: Date) => formatTime(date, use24h, twoDigitHours, language);

  let endPart: string;

  if (Zone.sameDay(endDate, today)) {
    endPart = endsAt(translations.endsToday, translations, formatTimeStr(endDate));
  } else if (Zone.sameDay(endDate, tomorrow)) {
    endPart = endsAt(translations.endsTomorrow, translations, formatTimeStr(endDate));
  } else {
    const endTime = atTime(translations, formatTimeStr(endDate));
    endPart = `${sentenceDate(endDate, language, translations)} ${endTime}`;
  }

  if (withStart ?? today.getTime() <= startDate.getTime()) {
    const startTimeStr = formatTimeStr(startDate);
    // "Ends tomorrow at 0:30" is a sentence of its own, so joining it after `multiDay`
    // ("until") read "22:30 until ends tomorrow at 0:30". It takes the language's `separator`
    // instead, as the all-day label does ("All day, ends tomorrow"): "22:30, ends tomorrow at
    // 0:30", "22:30，明天 0:30 结束". A later end keeps `multiDay`, since a date reads naturally
    // after it.
    if (Zone.sameDay(endDate, today) || Zone.sameDay(endDate, tomorrow)) {
      return `${startTimeStr}${translations.separator}${endPart}`;
    }
    // A `multiDay` that opens the language's own `endsToday` is that verb, "ends", rather than
    // a word for "until", so what follows the start time is a clause like the one above and
    // takes its separator. Finnish writes the end this way, because its word for "until"
    // follows the day: "10:00, päättyy maanantaina", not "10:00 päättyy maanantaina".
    const joiner = translations.endsToday.startsWith(`${translations.multiDay} `)
      ? translations.separator
      : ' ';
    return `${startTimeStr}${joiner}${translations.multiDay} ${endPart}`;
  } else {
    if (Zone.sameDay(endDate, today) || Zone.sameDay(endDate, tomorrow)) {
      return endPart;
    } else {
      return `${translations.multiDay} ${endPart}`;
    }
  }
}

/**
 * The part of a multi-day all-day event's time text that follows the all-day label.
 *
 * Returns the remainder alone rather than the joined phrase, so `allday_badge` can draw
 * the label as a pill and this text after it. `formatEventTime` puts the separator back.
 *
 * @param endDate Inclusive end date of the event
 * @param language Language code, which selects the date order
 * @param translations Resolved translations for that language
 * @param weekdays Which of the language's weekday names the date takes
 * @returns The end-date phrase, with no leading label and no separator
 */
function formatMultiDayAllDayEnd(
  endDate: Date,
  language: string,
  translations: Types.Translations,
  weekdays: 'fullDaysOfWeek' | 'daysOfWeek' = 'fullDaysOfWeek',
): string {
  const now = new Date();
  const today = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
  const tomorrow = new Date(today);
  Zone.setDate(tomorrow, Zone.date(tomorrow) + 1);

  if (Zone.sameDay(endDate, today)) {
    return endsWithoutTime(translations.endsToday);
  }

  if (Zone.sameDay(endDate, tomorrow)) {
    return endsWithoutTime(translations.endsTomorrow);
  }

  return `${translations.multiDay} ${sentenceDate(endDate, language, translations, weekdays)}`;
}

/**
 * The day an event ends, for a line with little room: "until Fri, Jan 8", or "ends tomorrow".
 *
 * @param end - Event end, as Home Assistant sent it: the moment after its last
 * @param language - Card language
 * @returns The phrase
 */
export function formatLastDay(end: Types.CalendarEventData['end'], language: string): string {
  const over = end.dateTime ? Zone.parse(end.dateTime) : parseAllDayDate(end.date ?? '');
  return formatMultiDayAllDayEnd(
    new Date(over.getTime() - 1),
    language,
    Localize.getTranslations(language),
    'daysOfWeek',
  );
}

/**
 * The formats `sentenceDate` writes a day in, one per card language, or `null` for a language
 * the browser has no data for.
 */
const sentenceDateFormats = intlCache<string, Intl.DateTimeFormat | null>();

/**
 * The browser's format for a day inside a sentence, in a card language.
 *
 * The weekday in full and the month in the language's short form: "Friday, Oct 23",
 * "23. Okt.", "okt. 23., péntek". Where CLDR's short form writes the month as a number, as it
 * does in Czech, Slovak, Finnish, Bulgarian and Lithuanian ("23. 10."), the month is named in
 * full instead ("23. října"), as those languages name it in running text.
 *
 * `null` where the browser has no data for the language, nor for the one its readers read as
 * well ({@link intlSpeaks}), and would answer in English. `sentenceDate` then writes the date
 * from the card's own month names, the one place the card has its own words for what `Intl`
 * would write, so there the date stays in the card's language rather than reading in English.
 *
 * @param language Card language, as the translations were resolved for it
 * @returns The format, or `null`
 */
function sentenceDateFormat(language: string): Intl.DateTimeFormat | null {
  let format = sentenceDateFormats.get(language);
  if (format !== undefined) return format;

  format = null;
  try {
    if (intlSpeaks(Intl.DateTimeFormat, language)) {
      const options = { weekday: 'long', day: 'numeric', timeZone: 'UTC' } as const;
      const short = new Intl.DateTimeFormat(intlLocales(language), { ...options, month: 'short' });
      const month = short.formatToParts(Date.UTC(2000, 9, 23, 12)).find((p) => p.type === 'month');
      format = /^\d+$/.test(month?.value ?? '')
        ? new Intl.DateTimeFormat(intlLocales(language), { ...options, month: 'long' })
        : short;
    }
  } catch {
    format = null;
  }
  sentenceDateFormats.set(language, format);
  return format;
}

/**
 * The day an event ends, as a sentence names it: "Friday, Oct 23" in "until Friday, Oct 23".
 *
 * The browser writes the date in the card's language, so its order, punctuation, and the form
 * and case of its month are CLDR's: "pátku 23. října", "okt. 23., péntek", "10월 23일 금요일".
 * The weekday is the language's own `fullDaysOfWeek`, put where CLDR puts the weekday, because
 * its form depends on the word before it, which CLDR cannot know: Czech `do` takes the
 * genitive, "do pátku", where CLDR writes "pátek".
 *
 * Where the browser has no data for the language, as Chromium has none for Icelandic, the date
 * is built from the card's own `months` instead, in the order the card gave the language before
 * the browser wrote it. Everywhere else `months` names the date column's months only.
 *
 * @param date The day
 * @param language Language code
 * @param translations Resolved translations for that language
 * @param weekdays Which of the language's weekday names it takes
 * @returns The day as it reads after `multiDay`
 */
function sentenceDate(
  date: Date,
  language: string,
  translations: Types.Translations,
  weekdays: 'fullDaysOfWeek' | 'daysOfWeek' = 'fullDaysOfWeek',
): string {
  const weekday = translations[weekdays][Zone.day(date)];
  const lang = language?.toLowerCase() || Localize.DEFAULT_LANGUAGE;
  const format = sentenceDateFormat(Localize.TRANSLATIONS[lang] ? lang : Localize.DEFAULT_LANGUAGE);

  if (format) {
    // The local day, written as noon UTC on the same date, for a format that reads it in UTC:
    // a format keeps the zone it was made in, and this one is kept for as long as the page is
    // open, so in the local zone it would name the wrong day once the device's zone changed.
    const day = new Date(Date.UTC(Zone.year(date), Zone.month(date), Zone.date(date), 12));
    return format
      .formatToParts(day)
      .map((part) => (part.type === 'weekday' ? weekday : part.value))
      .join('');
  }

  const day = Zone.date(date);
  const month = translations.months[Zone.month(date)];
  switch (Localize.getDateFormatStyle(language)) {
    case 'day-dot-month':
      return `${weekday}, ${day}. ${month}`;
    case 'month-day':
      return `${weekday}, ${month} ${day}`;
    case 'day-month':
    default:
      return `${weekday}, ${day} ${month}`;
  }
}
