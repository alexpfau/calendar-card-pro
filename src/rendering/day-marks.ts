/**
 * What a day holds as a capsule of colors, one segment for each thing on it, wherever a day is too
 * small for its events' names.
 */

import { type TemplateResult, html } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import type { TodoNarrowMark } from './todo-seam';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as MonthTints from '../utils/month-tints';
/**
 * The color an event's segment of a capsule takes: its calendar's accent, or the duplicate
 * accent on a row two calendars share, as its row's accent bar is drawn.
 *
 * @param event - The event, as the day model lists it
 * @param config - Card configuration, resolved for month
 * @param hass - Connection whose template values are drawn
 * @returns A CSS color
 */
function markColor(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): string {
  const merged =
    event._mergedFrom && event._mergedFrom.length > 1 ? config.duplicate_accent_color : undefined;
  return (
    merged ||
    EventUtils.getEntityAccentColorWithOpacity(
      event._entityId,
      config,
      undefined,
      event,
      EntityColors.entityColors(),
      hass,
    )
  );
}

/**
 * A day's capsule, under a narrow month's number: one equal segment per event, in its calendar's color, in the day's
 * order, and on a card with lists, one per to-do too, in its list's color, in its Day List's
 * order (`TodoLeaves.narrow`). A single event is a dot. The capsule grows a segment's width per
 * event up to six; from the seventh it keeps that width and its segments narrow, which the
 * stylesheet does, so nothing here depends on layout. Past `MONTH_NARROW_MARKS` a segment would be
 * narrower than a pixel, so the later events and to-dos draw none. A day without either keeps an
 * empty capsule, so every day is as tall as one with events. Hidden from assistive technology, as the
 * capsule is: the day's cell is named with its full count (`monthCellName`).
 *
 * @param events - The day's events, as the day model lists them
 * @param config - Card configuration, resolved for month
 * @param marks - The day's events and to-dos in order, where it holds to-dos
 * @param hass - Connection whose template values are drawn
 * @returns The capsule
 */
export function renderDayMarks(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  marks?: ReadonlyArray<TodoNarrowMark>,
  hass?: Types.Hass | null,
): TemplateResult {
  // What tints its days is their wash and line, and no segment.
  const drawn = marks?.filter((mark) => 'color' in mark || !MonthTints.isTint(events[mark.event]));
  const colors = drawn
    ? drawn
        .slice(0, Constants.UI.MONTH_NARROW_MARKS)
        .map((mark) => ('color' in mark ? mark.color : markColor(events[mark.event], config, hass)))
    : events
        .filter((event) => !MonthTints.isTint(event))
        .slice(0, Constants.UI.MONTH_NARROW_MARKS)
        .map((event) => markColor(event, config, hass));
  return html`<span class="month-narrow-marks" aria-hidden="true"
    >${colors.map(
      (color) =>
        html`<span class="month-narrow-mark" style=${styleMap({ backgroundColor: color })}></span>`,
    )}</span
  >`;
}
