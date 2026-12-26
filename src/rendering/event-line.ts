/**
 * What a short line says of an event, wherever one stands on a line with others: Agenda's Summary
 * (`summary.ts`) and Now & Next (`now-next.ts`).
 */

import { nothing } from 'lit';

import * as Leaves from './leaves';
import type { EventPresentation } from './presentation';
import * as PrivateLock from './private-lock';
import type * as Types from '../config/types';
import * as Localize from '../translations/localize';
import * as EntityColors from '../utils/entity-colors';
import * as FormatUtils from '../utils/format';

/** The color a title takes from the card. */
export const EVENT_INK = 'var(--calendar-card-color-event)';

/**
 * A moment as the card writes it on such a line.
 *
 * @param date - The moment
 * @param config - Card configuration
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @returns Its reading, isolated for direction
 */
export function clockReading(
  date: Date,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): string {
  return FormatUtils.isolateClockReadings(
    FormatUtils.formatTime(
      date,
      FormatUtils.resolveTimeFormat24h(config, hass),
      config.time_two_digit_hours,
      language,
    ),
  );
}

/**
 * An event's faces and labels, and its title's own color: as a Month line's, a calendar's own title
 * color, and a private event's lock last in its labels.
 *
 * @param event - The event
 * @param presentation - What a row draws of it
 * @param hass - Home Assistant instance
 * @param quiet - Whether something else says its names
 * @param inked - Whether the line gives all it says one color, which the lock then takes
 * @returns The labels, or `nothing`, and the color where the calendar sets one
 */
export function lineLabels(
  event: Types.CalendarEventData,
  { contentParts: parts }: EventPresentation,
  hass: Types.Hass | null | undefined,
  quiet: boolean,
  inked = false,
): { labels: unknown; titleColor: string | undefined } {
  const own = event._matchedConfig?.color;
  const titleColor =
    !parts.titlePill && own && !EntityColors.isAccentTextSentinel(own) ? own : undefined;
  const label = Leaves.renderLabelRun(parts, event._matchedConfig, hass, quiet);
  const lock = event._privateTitle
    ? PrivateLock.renderRowLock(
        inked ? undefined : (titleColor ?? (parts.titlePill ? undefined : EVENT_INK)),
      )
    : nothing;
  return {
    labels: lock === nothing ? label : label === nothing ? lock : [label, lock],
    titleColor,
  };
}

/**
 * What a line's name says, in the order the line shows it.
 *
 * @param words - Its parts; one that says nothing is left out
 * @param language - Card language
 * @returns The name, each part isolated for direction
 */
export function spokenLine(
  words: ReadonlyArray<string | null | undefined>,
  language: string,
): string {
  return words
    .filter((word): word is string => typeof word === 'string' && word.trim() !== '')
    .map((word) => `\u2068${word.trim()}\u2069`)
    .join(Localize.getTranslations(language).separator);
}
