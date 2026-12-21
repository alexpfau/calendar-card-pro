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

import { intlCache, intlLocales } from '../../translations/intl-locales';
import { getTimeFormat24h } from '../../utils/helpers';
import { type WeekHome, getFirstDayOfWeek, isWeekendDate } from '../../utils/week';
import * as Zone from '../../utils/zone';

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

const periods = intlCache<string, { period: string; before: boolean; gap: string } | null>();

/**
 * A language's own 12-hour day period at an hour, as the card takes it from `Intl`
 * (`format.ts` › `nativeDayPeriod`), or null where the card writes AM and PM.
 *
 * @param language - A language tag
 * @param hour - 0 to 23
 * @returns The period and its side, or null
 */
function dayPeriod(language: string, hour: number) {
  const key = `${language.toLowerCase()} ${hour}`;
  const cached = periods.get(key);
  if (cached !== undefined) return cached;
  let found: { period: string; before: boolean; gap: string } | null = null;
  try {
    const parts = new Intl.DateTimeFormat(
      intlLocales(language.toLowerCase()),
      Zone.intl({ hour: 'numeric', minute: '2-digit', hour12: true }),
    ).formatToParts(Zone.at(2000, 0, 1, hour, 5));
    const at = parts.findIndex((part) => part.type === 'dayPeriod');
    const hourAt = parts.findIndex((part) => part.type === 'hour');
    const period = parts[at]?.value.trim();
    if (period && hourAt !== -1 && !/^[ap]m$/i.test(period.replace(/[\s.]/g, ''))) {
      const between = parts.slice(Math.min(at, hourAt) + 1, Math.max(at, hourAt));
      found = {
        period,
        before: at < hourAt,
        gap: between.some((part) => /\s/.test(part.value)) ? ' ' : '',
      };
    }
  } catch {
    // A tag `Intl` rejects writes AM and PM.
  }
  periods.set(key, found);
  return found;
}

/**
 * A time as the card writes one (`format.ts` › `formatTime`), on the clock it resolves
 * (`resolveTimeFormat24h`): `time_24h` where set, else Home Assistant's, else 12 hours. A 12-hour
 * time takes its language's own day period where `Intl` writes one, "4:00 م", as the card's does.
 *
 * @param date - The time
 * @param config - `time_24h` and `time_two_digit_hours`
 * @param home - Home Assistant
 * @param language - The language the time is written in; AM and PM without one
 * @returns "16:00", "4:00 PM"
 */
export function formatTime(
  date: Date,
  config: { readonly time_24h?: unknown; readonly time_two_digit_hours?: unknown },
  home?: Home | null,
  language?: string,
): string {
  const use24h =
    config.time_24h === true ||
    (config.time_24h !== false && getTimeFormat24h(home?.locale, false));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const hour = Zone.hours(date);
  const minutes = pad(Zone.minutes(date));
  if (use24h) return `${config.time_two_digit_hours ? pad(hour) : hour}:${minutes}`;
  const digits = `${config.time_two_digit_hours ? pad(hour % 12 || 12) : hour % 12 || 12}:${minutes}`;
  const native = language ? dayPeriod(language, hour) : null;
  if (!native) return `${digits} ${hour >= 12 ? 'PM' : 'AM'}`;
  return native.before
    ? `${native.period}${native.gap}${digits}`
    : `${digits}${native.gap}${native.period}`;
}
