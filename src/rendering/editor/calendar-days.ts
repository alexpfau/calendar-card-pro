/**
 * The card's week and clock rules, as Split's review needs them: the first day of the week, the
 * weekend and the time a row shows. The week is the card's own resolver, `utils/week.ts`, which
 * imports nothing, so the editor reads the very rules the calendar does. The clock is mirrored
 * from `utils/format.ts` rather than imported, because that module brings every card translation
 * and Day.js locale with it, which would more than double what Split costs the editor. The day
 * arithmetic itself is not mirrored: it is the card's own, from `utils/dates.ts`, which imports
 * nothing.
 *
 * DOM-free. `tests/editor-split-review.test.ts` pins `formatTime` against the card's own.
 */

import { getTimeFormat24h } from '../../utils/helpers';
import { type WeekHome, getFirstDayOfWeek, isWeekendDate } from '../../utils/week';

/** The parts of Home Assistant the week and the clock are read from. */
export interface Home extends WeekHome {
  readonly locale?: WeekHome['locale'] & { readonly time_format?: string };
}

/**
 * The card's first day of the week (`week.ts` › `getFirstDayOfWeek`), for a configured value
 * the editor has not narrowed: anything but `sunday` or `monday` follows Home Assistant.
 *
 * @param configured - `first_day_of_week`
 * @param locale - Home Assistant's locale
 * @returns 0 for Sunday to 6 for Saturday
 */
export function firstDayOfWeek(configured: unknown, locale?: Home['locale']): number {
  return getFirstDayOfWeek(
    configured === 'sunday' || configured === 'monday' ? configured : 'system',
    locale,
  );
}

/** The card's weekend (`week.ts` › `isWeekendDate`): the home's country, else its language. */
export const isWeekend = isWeekendDate;

/**
 * A time as the card writes one (`format.ts` › `formatTime`), on the clock it resolves
 * (`resolveTimeFormat24h`): `time_24h` where set, else Home Assistant's, else 12 hours.
 *
 * @param date - The time
 * @param config - `time_24h` and `time_two_digit_hours`
 * @param home - Home Assistant
 * @returns "16:00", "4:00 PM"
 */
export function formatTime(
  date: Date,
  config: { readonly time_24h?: unknown; readonly time_two_digit_hours?: unknown },
  home?: Home | null,
): string {
  const use24h =
    config.time_24h === true ||
    (config.time_24h !== false && getTimeFormat24h(home?.locale, false));
  const pad = (n: number): string => String(n).padStart(2, '0');
  let hours = date.getHours();
  const minutes = pad(date.getMinutes());
  const meridiem = use24h ? '' : hours >= 12 ? ' PM' : ' AM';
  if (!use24h) hours = hours % 12 || 12;
  return `${config.time_two_digit_hours ? pad(hours) : hours}:${minutes}${meridiem}`;
}
