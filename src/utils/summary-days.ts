/**
 * The days of Agenda's Summary (backlog item 769) that List has no row for: those everything on is
 * over, which a Summary still draws to say how much it was.
 */

import * as EventUtils from './events';
import * as FormatUtils from './format';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

/** Whether a day holds nothing but the notice that it is free. */
const isFree = (day: Types.EventsByDay) => day.events.every((event) => event._isEmptyDay);

const keyOf = (day: Types.EventsByDay) => FormatUtils.getLocalDateKey(new Date(day.timestamp));

/**
 * How many events each day holds, the notice that it is free aside.
 *
 * @param days - Days as the card groups them
 * @returns The counts, by date
 */
export function eventCounts(days: ReadonlyArray<Types.EventsByDay>): ReadonlyMap<string, number> {
  return new Map(
    days.map((day) => [keyOf(day), day.events.filter((event) => !event._isEmptyDay).length]),
  );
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
  const latestFirst = ViewConfig.listsLatestFirst(config, 'list');
  return [...(notice ? [] : days), ...added].sort((a, b) =>
    latestFirst ? b.timestamp - a.timestamp : a.timestamp - b.timestamp,
  );
}
