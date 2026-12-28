/**
 * The days of Agenda's Summary (backlog item 769), as far as they are not List's: an event over
 * several days may stand on a later one than its first, and a day everything on is over stays, to
 * say how much it was.
 */

import * as EventUtils from './events';
import * as FormatUtils from './format';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

/** Whether a day holds nothing but the notice that it is free. */
const isFree = (day: Types.EventsByDay) => day.events.every((event) => event._isEmptyDay);

/** Whether a row counts on its day. */
const counts = ({ _isEmptyDay, _standsOnce }: Types.CalendarEventData) =>
  !_isEmptyDay && _standsOnce?.at !== 'came';

const keyOf = (day: Types.EventsByDay) => FormatUtils.getLocalDateKey(new Date(day.timestamp));

/** What the card hands {@link standOnce}. */
interface Once {
  /** The first date past the page. */
  readonly until: string;
  /** The date an event was given for want of room on its first (`SummaryController.placeOf`). */
  placeOf(key: string): string | undefined;
}

/**
 * Has each event over several days stand where the Summary found room for it: on its first day in
 * view, as List groups it, or on a later one, a free day among them. Its first day keeps it as well,
 * undrawn, so its room is measured there whichever day it is drawn on.
 *
 * @param days - The days as List groups them
 * @param once - The page and the places
 * @param config - Card configuration, resolved for List
 * @param language - Card language
 * @param hass - Home Assistant, whose locale decides the week's first day
 * @returns The days in the card's order
 */
export function standOnce(
  days: Types.EventsByDay[],
  { until, placeOf }: Once,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): Types.EventsByDay[] {
  const today = FormatUtils.getLocalDateKey(new Date());
  const later = new Map<string, Types.CalendarEventData[]>();
  const alike = new Map<string, number>();
  const drawn = days.map((day) => {
    const date = keyOf(day);
    const events = day.events.map((event) => {
      const once = EventUtils.onceFrom(event, date, until, hass);
      if (!once) return event;
      const source = { _sourceStart: event.start, _sourceEnd: event.end };
      // A calendar may send two of one title and one start, without an id to tell them apart.
      const { uid, summary } = event._source ?? {};
      const { start, end } = event;
      const same = JSON.stringify([event._entityId, uid, summary, start, end]);
      const nth = alike.get(same) ?? 0;
      alike.set(same, nth + 1);
      const key = `${same}${nth}`;
      // Someone who leaves at a time of day leaves on that day, a night's work begins on its evening,
      // and a day that is over is no place to go.
      const free =
        event.start.dateTime && EventUtils.beginsOn(event, date)
          ? []
          : once.days.filter((each) => config.show_past_events || each >= today);
      const place = placeOf(key);
      const at = place !== undefined && free.includes(place) ? 'away' : 'first';
      const elsewhere = (date: string, at: Types.StandsOnce['at']): Types.CalendarEventData => ({
        ...event,
        ...source,
        start: { date },
        end: { date },
        _isMultiDaySegment: true,
        _standsOnce: { key, days: free, at },
      });
      if (at === 'away')
        later.set(place!, [...(later.get(place!) ?? []), elsewhere(place!, 'came')]);
      const stands: Types.StandsOnce = { key, days: free, at };
      if (free.length > 0) stands.later = elsewhere(date, 'later');
      return { ...once.row, ...source, _standsOnce: stands };
    });
    // The same day where nothing on it is another, so that what is drawn of it stays.
    return events.every((event, at) => event === day.events[at]) ? day : { ...day, events };
  });
  for (const [date, events] of later) {
    const at = drawn.findIndex((each) => keyOf(each) === date);
    const own = drawn[at]?.events.filter((event) => !event._isEmptyDay);
    if (own) drawn[at] = { ...drawn[at], events: [...own, ...events] };
    else {
      const free = EventUtils.emptyDay(FormatUtils.parseAllDayDate(date), config, language, hass);
      drawn.push({ ...free, events });
    }
  }
  return inOrder(drawn, config);
}

/** Days in the card's order. */
function inOrder(days: Types.EventsByDay[], config: Types.Config): Types.EventsByDay[] {
  const latestFirst = ViewConfig.listsLatestFirst(config, 'list');
  return days.sort((a, b) => (latestFirst ? b.timestamp - a.timestamp : a.timestamp - b.timestamp));
}

/**
 * How many events each day holds. The notice that it is free is none, and what came from another day
 * counts on that one.
 *
 * @param days - Days as the card groups them
 * @returns The counts, by date
 */
export function eventCounts(days: ReadonlyArray<Types.EventsByDay>): ReadonlyMap<string, number> {
  return new Map(days.map((day) => [keyOf(day), day.events.filter(counts).length]));
}

/**
 * Adds the days everything on is over to those the card groups.
 *
 * Not on a card that skips its first events (`skip_first_events`), which continues another card's
 * days: a day that is over is that card's.
 *
 * @param days - The days as List groups them
 * @param over - The dates everything on is over, at local midnight
 * @param config - Card configuration, resolved for List
 * @param language - Card language
 * @param hass - Home Assistant, whose locale decides the week's first day
 * @returns The days in the card's order, the same array where none is added
 */
export function withEndedDays(
  days: Types.EventsByDay[],
  over: ReadonlyArray<Date>,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): Types.EventsByDay[] {
  if (config.skip_first_events) return days;
  const drawn = new Set(days.map(keyOf));
  const added = over
    .filter((date) => !drawn.has(FormatUtils.getLocalDateKey(date)))
    .map((date) => EventUtils.emptyDay(date, config, language, hass));
  if (added.length === 0) return days;
  // The one notice a card with nothing left to show gives, which these days answer.
  const today = FormatUtils.getLocalDateKey(new Date());
  const notice =
    days.length === 1 &&
    isFree(days[0]) &&
    !config.show_empty_days &&
    !(config.show_empty_today && keyOf(days[0]) === today);
  return inOrder([...(notice ? [] : days), ...added], config);
}
