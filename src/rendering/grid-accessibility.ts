/**
 * Grid-only accessible event names. Visual disclosure must not remove an event from the
 * accessibility tree or expose details the author intentionally disabled.
 */

import { type EventContentParts, eventWeatherContent } from './leaves';
import { buildEventPresentation } from './presentation';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { getNowString } from '../translations/dayjs';
import { calendarName } from '../utils/calendar-names';
import * as EventUtils from '../utils/events';
import {
  formatEventDuration,
  formatTime,
  getCalendarDayDiff,
  resolveTimeFormat24h,
} from '../utils/format';
import { resolveLabelType } from '../utils/helpers';

function labelNames(
  event: Types.CalendarEventData,
  parts: EventContentParts,
  config: Types.Config,
  hass?: Types.Hass | null,
): string[] {
  // The row's one label, where it draws one, is the one part its calendar's label draws.
  // With `show_labels` off the parts carry none, but the name still says which calendar it is.
  const mergedLabels =
    config.show_labels === false
      ? EventUtils.resolveMergedLabels(event, config, hass)
      : parts.mergedLabels;
  const drawsLabel =
    config.show_labels === false
      ? Boolean(EventUtils.resolveEntityLabel(event._entityId, config, event, hass))
      : Boolean(parts.entityLabel);
  const labels: Types.ResolvedLabel[] =
    mergedLabels ??
    (drawsLabel ? EventUtils.resolveLabelParts(event._entityId, config, event, hass) : []);
  return labels.flatMap(({ value, type, entityId, person }) => {
    const shape = resolveLabelType(value, type);
    if (shape === 'none') return [];
    if (shape === 'text') return [value];
    // A person's picture is named by the person, whose name is their own; any other icon or
    // picture stands for its calendar, named as the card names it everywhere else.
    if (person !== undefined) {
      const name = hass?.states[person]?.attributes.friendly_name;
      return [typeof name === 'string' && name.trim() ? name : person];
    }
    const calendar = entityId ?? event._entityId;
    return calendar ? [calendarName(calendar, config, hass)] : [];
  });
}

/**
 * Name a timed banner (`multiday_banners`): who it belongs to, its title and its whole time
 * span, whether or not the banner had room to draw its times. A banner draws nothing else, so
 * its name says nothing else.
 *
 * @param event - The banner's event, with its own start and end
 * @param parts - Its shared content
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The name
 */
export function gridBannerAccessibleName(
  event: Types.CalendarEventData,
  parts: EventContentParts,
  config: Types.Config,
  hass?: Types.Hass | null,
): string {
  const words = [
    ...labelNames(event, parts, config, hass),
    event.summary,
    parts.shouldShowTime ? parts.eventTime : '',
  ];
  return words
    .filter((word): word is string => typeof word === 'string' && word.trim().length > 0)
    .map((word) => `\u2068${word.trim()}\u2069`)
    .join(', ');
}

/**
 * Name a timed block using configured presentation and original, never clipped, source times.
 * In a grid drawing lanes it begins with the lane's name, which the strip under the date shows
 * to the eye only, unless its label already says it.
 */
export function gridEventAccessibleName(
  event: Types.CalendarEventData,
  parts: EventContentParts,
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  laneName?: string,
): string {
  const source = event._gridSource
    ? { ...event, start: event._gridSource.start, end: event._gridSource.end }
    : event;
  const original =
    source.start.dateTime !== event.start.dateTime || source.end.dateTime !== event.end.dateTime
      ? buildEventPresentation(source, config, language, hass).contentParts
      : parts;
  const weather = eventWeatherContent(event, config, weatherForecasts, 'row', hass);
  // The now line is how the grid shows an event under way, and it is hidden from assistive
  // technology, so the name says it instead. Judged on the block itself, not its source, as
  // the line is: a block in tomorrow's column of an event running now is not where now is.
  const now =
    ViewConfig.resolveTimeGridOption(config, 'show_now_line') &&
    EventUtils.isEventCurrentlyRunning(event)
      ? getNowString(language)
      : '';
  const labels = labelNames(event, parts, config, hass);
  const lane =
    laneName && !labels.some((label) => label.trim() === laneName.trim()) ? [laneName] : [];
  let time = original.eventTime;
  if (!config.show_end_time && source.start.dateTime && source.end.dateTime) {
    const start = new Date(source.start.dateTime);
    const end = new Date(source.end.dateTime);
    if (getCalendarDayDiff(start, end) > 0) {
      time = formatTime(
        start,
        resolveTimeFormat24h(config, hass),
        config.time_two_digit_hours,
        language,
      );
      const duration = config.show_duration ? formatEventDuration(source, language) : null;
      if (duration) time += `\u00a0${duration}`;
    }
  }
  const words = [
    ...lane,
    ...labels,
    event.summary,
    now,
    original.shouldShowTime ? time : '',
    // Time left is named on the block that draws it, the one under way, as its percentage is
    // below: rebuilt from the whole event, it would be named on every day's block.
    original.timeLeft ? (parts.timeLeft ? parts.countdownStr : '') : original.countdownStr,
    parts.eventLocation,
    parts.eventDescription,
    weather?.showTemp ? `${weather.forecast.temperature}\u00b0` : '',
    weather?.showUvIndex ? `UV${weather.forecast.uv_index}` : '',
    weather?.conditionText,
    // The block's own percentage, not the source's: rebuilt from the whole event, the
    // source counts as running on every day it covers, so every day's block would
    // announce it. The block measures the same whole event, on today's block only.
    parts.progressPercentage !== null && config.show_progress_bar
      ? `${Math.round(parts.progressPercentage)}%`
      : '',
  ];
  return words
    .filter((word): word is string => typeof word === 'string' && word.trim().length > 0)
    .map((word) => `\u2068${word.trim()}\u2069`)
    .join(', ');
}
