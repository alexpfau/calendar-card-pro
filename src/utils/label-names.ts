/**
 * The words a calendar label stands for, as a screen reader says them: the text of a text
 * label, a person's name for a person's picture, and the calendar's own name for any other
 * icon or picture. Shared by Grid's accessible names and by the names `show_labels: false`
 * keeps for the rows that no longer draw their label.
 */

import { calendarName } from './calendar-names';
import * as EventUtils from './events';
import { resolveLabelType } from './helpers';
import type * as Types from '../config/types';

/**
 * Name the labels of a row.
 *
 * @param event - The row's event
 * @param labels - The resolved labels to name
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns One word or phrase per label that stands for something
 */
export function labelWords(
  event: Types.CalendarEventData,
  labels: Types.ResolvedLabel[],
  config: Types.Config,
  hass?: Types.Hass | null,
): string[] {
  return labels.flatMap(({ value, type, entityId, person }) => {
    const shape = resolveLabelType(value, type);
    if (shape === 'none') return [];
    if (shape === 'text' || shape === 'tag') return [value];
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
 * The labels a row would draw, whether or not `show_labels` lets it.
 *
 * @param event - The row's event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The row's resolved labels, empty where it has none
 */
export function drawableLabels(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): Types.ResolvedLabel[] {
  const merged = EventUtils.resolveMergedLabels(event, config, hass);
  if (merged) return merged;
  return EventUtils.resolveEntityLabel(event._entityId, config, event, hass)
    ? EventUtils.resolveLabelParts(event._entityId, config, event, hass)
    : [];
}

/**
 * The names a row keeps for a screen reader while `show_labels: false` hides its label, so
 * hiding the label never takes away which calendar the event belongs to.
 *
 * @param event - The row's event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The names in drawing order, or `undefined` where labels are shown or nothing is hidden
 */
export function hiddenLabelNames(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): string[] | undefined {
  if (config.show_labels !== false) return undefined;
  const names = labelWords(event, drawableLabels(event, config, hass), config, hass);
  return names.length ? names : undefined;
}
