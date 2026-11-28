/**
 * The card's week and clock rules, as Split's review needs them: the first day of the week, the
 * weekend and the time a row shows. Mirrored from `utils/format.ts` rather than imported, because
 * that module brings every card translation and Day.js locale with it, which would more than
 * double what Split costs the editor. The day arithmetic itself is not mirrored: it is the card's
 * own, from `utils/dates.ts`, which imports nothing.
 *
 * DOM-free. `tests/editor-split-review.test.ts` pins each helper against the card's own, over
 * every country and language code they are asked about, and the tables by value, so a change
 * to the card's that is not made here fails there.
 */

import { getTimeFormat24h } from '../../utils/helpers';

/** `format.ts` › `WEEKEND_BY_COUNTRY`: where the weekend is not Saturday and Sunday. */
export const WEEKEND_BY_COUNTRY: Readonly<Record<string, readonly number[]>> = {
  AF: [4, 5],
  BH: [5, 6],
  DZ: [5, 6],
  EG: [5, 6],
  IL: [5, 6],
  IN: [0],
  IQ: [5, 6],
  IR: [5],
  JO: [5, 6],
  KW: [5, 6],
  LY: [5, 6],
  OM: [5, 6],
  QA: [5, 6],
  SA: [5, 6],
  SD: [5, 6],
  SY: [5, 6],
  UG: [0],
  YE: [5, 6],
};

/** `format.ts` › `WEEKEND_BY_LOCALE`, for a home with no country set. */
const WEEKEND_BY_LOCALE: Readonly<Record<string, readonly number[]>> = {
  ar: [5, 6],
  fa: [5],
  he: [5, 6],
  hi: [0],
  ml: [0],
  ta: [0],
  te: [0],
};

/** `format.ts` › `FIRST_DAY_BY_LOCALE`: where the week does not start on Monday. */
const FIRST_DAY_BY_LOCALE: Readonly<Record<string, number>> = {
  af: 0,
  ar: 6,
  bn: 0,
  en: 0,
  'en-gb': 1,
  fa: 6,
  he: 0,
  hi: 0,
  id: 0,
  is: 0,
  ja: 0,
  ko: 0,
  ml: 0,
  pt: 0,
  'pt-br': 0,
  ta: 0,
  te: 0,
  th: 0,
  ur: 0,
  'zh-hans': 1,
  'zh-hant': 0,
};

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The parts of Home Assistant the weekend and the week's first day are read from. */
export interface Home {
  readonly config?: { readonly country?: string | null };
  readonly locale?: {
    readonly language?: string;
    readonly first_weekday?: string;
    readonly time_format?: string;
  };
}

/**
 * A tag's entry in a table: the full tag, then its base language.
 *
 * @param table - The table
 * @param tag - A language tag
 * @returns The entry, if any
 */
function byTag<T>(table: Readonly<Record<string, T>>, tag: string): T | undefined {
  const key = tag.toLowerCase();
  return table[key] ?? table[key.split('-')[0]];
}

/**
 * `format.ts` › `getFirstDayOfWeek`.
 *
 * @param configured - `first_day_of_week`
 * @param locale - Home Assistant's locale
 * @returns 0 for Sunday to 6 for Saturday
 */
export function firstDayOfWeek(configured: unknown, locale?: Home['locale']): number {
  if (configured === 'sunday') return 0;
  if (configured === 'monday') return 1;
  const explicit = WEEKDAYS.indexOf(locale?.first_weekday ?? '');
  if (explicit !== -1) return explicit;
  return locale?.language ? (byTag(FIRST_DAY_BY_LOCALE, locale.language) ?? 1) : 1;
}

/**
 * `format.ts` › `isWeekendDate`: the home's country, else its language, else Saturday and Sunday.
 *
 * @param date - A date
 * @param home - Home Assistant
 * @returns True on a weekend day
 */
export function isWeekend(date: Date, home?: Home | null): boolean {
  const country = home?.config?.country;
  const language = home?.locale?.language;
  const days = country
    ? (WEEKEND_BY_COUNTRY[country.toUpperCase()] ?? [0, 6])
    : language
      ? (byTag(WEEKEND_BY_LOCALE, language) ?? [0, 6])
      : [0, 6];
  return days.includes(date.getDay());
}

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
