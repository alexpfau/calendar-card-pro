/**
 * The second date a card can draw beside each Gregorian one (`secondary_calendar`): the same
 * day in the Hebrew, Hijri, Persian, Chinese or Korean calendar, written by `Intl` in the card's
 * language, so the card ships no calendar data and no strings of its own.
 *
 * Nothing here runs for a card that leaves the option unset: every caller asks
 * {@link secondaryCalendarOf} first and draws nothing on `null`.
 */
import { type SecondaryCalendar, secondaryCalendarNamed } from '../config/secondary-calendars';
import * as Types from '../config/types';
import { intlCache, intlLocales, utcCalendarDay } from '../translations/intl-locales';

/**
 * How much of the date a place draws.
 *
 * - `short`: day and month, as the Columns and Grid headers draw it
 * - `day`: just the day, as List draws it even on the first of a month
 * - `cell`: the day alone, as a Wide Month cell draws it, with its month where `named`
 * - `full`: day, month and year, as a title or an accessible name says it
 */
export type SecondaryForm = 'short' | 'day' | 'cell' | 'full';

/** The second date as drawn, and as assistive technology reads it where the two differ. */
export interface SecondaryText {
  /** What is drawn. */
  text: string;
  /** What is read, where it is not `text`: digits for a date drawn in Hebrew letters. */
  spoken?: string;
  /**
   * Narrower forms of `text`, widest first, for a place that draws the first that fits: a Wide
   * Month cell's named date, its month shortened, then its day alone. Absent where there is none.
   */
  narrower?: string[];
}

/**
 * The calendar a card draws its second date in, or `null` for none.
 *
 * @param config - Card configuration
 * @returns The calendar, or `null`
 */
export function secondaryCalendarOf(
  config: Pick<Types.Config, 'secondary_calendar'>,
): SecondaryCalendar | null {
  return secondaryCalendarNamed(config.secondary_calendar);
}

const formats = intlCache<string, Intl.DateTimeFormat | null>();

/**
 * A format writing one calendar, or `null` where the browser cannot: `Intl`, or a polyfill
 * standing in for it, falls back to Gregorian for a calendar it lacks instead of throwing, which
 * would draw the Gregorian date twice.
 *
 * Made with `timeZone: 'UTC'` and handed {@link utcCalendarDay}, so it names the day the card
 * draws whatever zone the device moves to while the format is cached.
 */
function formatFor(
  language: string,
  calendar: SecondaryCalendar,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat | null {
  const key = `${language}\u0000${calendar}\u0000${JSON.stringify(options)}`;
  if (formats.has(key)) return formats.get(key) ?? null;
  let format: Intl.DateTimeFormat | null;
  try {
    format = new Intl.DateTimeFormat(intlLocales(language), {
      ...options,
      calendar,
      timeZone: 'UTC',
    });
    if (format.resolvedOptions().calendar !== calendar) format = null;
  } catch {
    format = null;
  }
  formats.set(key, format);
  return format;
}

/**
 * The day of its month a date falls on in a calendar, as a number, or `null` where the browser
 * cannot write the calendar. Read from Latin digits, whatever the card's language writes.
 *
 * @param date - The local day
 * @param calendar - The calendar
 * @returns The day, from 1
 */
export function secondaryDayNumber(date: Date, calendar: SecondaryCalendar): number | null {
  const format = formatFor('en', calendar, { day: 'numeric', numberingSystem: 'latn' });
  const day = format?.formatToParts(utcCalendarDay(date)).find((part) => part.type === 'day');
  const value = day ? Number(day.value) : NaN;
  return Number.isFinite(value) ? value : null;
}

/** Whether a language reads the Chinese and Korean months by name rather than as numbers. */
function readsLunarMonthNames(language: string): boolean {
  return ['zh', 'ja', 'ko'].includes(language.toLowerCase().split('-')[0]);
}

/** Whether a card writes a Hebrew date in Hebrew letters. */
function writesHebrewLetters(language: string, calendar: SecondaryCalendar): boolean {
  return calendar === 'hebrew' && language.toLowerCase().split('-')[0] === 'he';
}

const UNITS = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/**
 * A number in Hebrew letters, as a Hebrew date writes its day and year: the thousands left out,
 * 15 and 16 written ט״ו and ט״ז rather than spelling a divine name, a geresh after a single letter
 * and a gershayim before the last of several. `Intl` writes Hebrew dates in digits only.
 *
 * @param value - A day or a year
 * @returns The letters, "ג׳", "ט״ו", "תשפ״ז"
 */
export function hebrewNumeral(value: number): string {
  const n = Math.floor(value) % 1000;
  const rest = n % 100;
  const letters =
    HUNDREDS[Math.floor(n / 100)] +
    (rest === 15 ? 'טו' : rest === 16 ? 'טז' : TENS[Math.floor(rest / 10)] + UNITS[rest % 10]);
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`;
}

/** The options a form asks `Intl` for. */
function optionsFor(
  form: SecondaryForm | 'brief',
  language: string,
  calendar: SecondaryCalendar,
): Intl.DateTimeFormatOptions {
  if (form === 'day') return { day: 'numeric' };
  const numericMonth =
    (calendar === 'chinese' || calendar === 'dangi') && !readsLunarMonthNames(language);
  const month = numericMonth ? 'numeric' : form === 'brief' ? 'short' : 'long';
  return form === 'full' ? { day: 'numeric', month, year: 'numeric' } : { day: 'numeric', month };
}

/**
 * A date written in a second calendar, in the card's language.
 *
 * A Wide Month cell (`cell`) draws the day alone, its month named where `named`: on the
 * calendar's 1st, and on the page's first day, so the month in progress is never left unnamed.
 * A named cell date carries its narrower forms too, the month shortened and then the day alone,
 * so a cell too narrow for the month's name still draws the day. In a card set in Hebrew a Hebrew
 * date is drawn in letters, and read in digits.
 *
 * @param date - The local day
 * @param calendar - The calendar
 * @param language - The card's language
 * @param form - How much of the date to write
 * @param named - For `cell`, whether to name the month whatever the day
 * @returns The text, or `null` where the browser cannot write the calendar
 */
export function secondaryDate(
  date: Date,
  calendar: SecondaryCalendar,
  language: string,
  form: SecondaryForm,
  named = false,
): SecondaryText | null {
  if (form === 'day') return writeDate(date, calendar, language, form);
  const day = secondaryDayNumber(date, calendar);
  if (day === null) return null;
  const shape = form === 'cell' ? (named || day === 1 ? 'short' : 'day') : form;
  const written = writeDate(date, calendar, language, shape);
  if (written === null || form !== 'cell' || shape === 'day') return written;
  const narrower: string[] = [];
  for (const each of ['brief', 'day'] as const) {
    const text = writeDate(date, calendar, language, each)?.text;
    if (text && text !== written.text && !narrower.includes(text)) narrower.push(text);
  }
  return narrower.length === 0 ? written : { ...written, narrower };
}

/** A date written in one shape, as {@link secondaryDate} returns it. */
function writeDate(
  date: Date,
  calendar: SecondaryCalendar,
  language: string,
  shape: Exclude<SecondaryForm, 'cell'> | 'brief',
): SecondaryText | null {
  const format = formatFor(language, calendar, optionsFor(shape, language, calendar));
  if (!format) return null;
  const parts = format.formatToParts(utcCalendarDay(date));
  const kept = shape === 'day' ? parts.filter((part) => part.type === 'day') : parts;
  const spoken = kept
    .map((part) => part.value)
    .join('')
    .trim();
  if (!writesHebrewLetters(language, calendar)) return { text: spoken };
  const text = kept
    .map((part) =>
      part.type === 'day' || part.type === 'year' ? hebrewNumeral(Number(part.value)) : part.value,
    )
    .join('')
    .trim();
  return { text, spoken };
}
