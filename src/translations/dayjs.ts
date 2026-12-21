/**
 * Relative-time formatting and Day.js locale configuration.
 */

import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

import 'dayjs/locale/ar';
import 'dayjs/locale/bg';
import 'dayjs/locale/ca';
import 'dayjs/locale/cs';
import 'dayjs/locale/da';
import 'dayjs/locale/de';
import 'dayjs/locale/el';
import 'dayjs/locale/en';
import 'dayjs/locale/es';
import 'dayjs/locale/et';
import 'dayjs/locale/eu';
import 'dayjs/locale/fi';
import 'dayjs/locale/fr';
import 'dayjs/locale/he';
import 'dayjs/locale/hr';
import 'dayjs/locale/hu';
import 'dayjs/locale/is';
import 'dayjs/locale/it';
import 'dayjs/locale/ja';
import 'dayjs/locale/ko';
import 'dayjs/locale/lt';
import 'dayjs/locale/lv';
import 'dayjs/locale/nb';
import 'dayjs/locale/nl';
import 'dayjs/locale/nn';
import 'dayjs/locale/pl';
import 'dayjs/locale/pt';
import 'dayjs/locale/ro';
import 'dayjs/locale/ru';
import 'dayjs/locale/sk';
import 'dayjs/locale/sl';
import 'dayjs/locale/sr';
import 'dayjs/locale/sr-cyrl';
import 'dayjs/locale/sv';
import 'dayjs/locale/th';
import 'dayjs/locale/tr';
import 'dayjs/locale/uk';
import 'dayjs/locale/vi';
import 'dayjs/locale/zh-cn';
import 'dayjs/locale/zh-tw';

import { intlCache, intlLocales, intlSpeaks } from './intl-locales';
import { DEFAULT_LANGUAGE } from './language-codes';
import * as Zone from '../utils/zone';

const relativeUnitFormatters = intlCache<string, Intl.RelativeTimeFormat>();

/** A unit a relative time is counted in. */
type RelativeUnit = 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year';

/**
 * Format a whole number of units, using the date word for tomorrow.
 *
 * @param value Number of whole units until the event
 * @param unit The unit counted
 * @param locale Language code
 * @param numeric `auto` writes one day as the word for tomorrow, `always` as "in 1 day"; by
 *   default only one day is written as the word
 * @returns Localized relative-unit string
 */
export function getRelativeUnitString(
  value: number,
  unit: RelativeUnit,
  locale: string,
  numeric: 'auto' | 'always' = unit === 'day' && value === 1 ? 'auto' : 'always',
): string {
  const mappedLocale = mapLocale(locale);
  const cacheKey = `${mappedLocale}:${numeric}`;
  let formatter = relativeUnitFormatters.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(intlLocales(mappedLocale), { numeric });
    relativeUnitFormatters.set(cacheKey, formatter);
  }
  return formatter.format(value, unit);
}

const nowLabels = intlCache<string, string>();

/**
 * The language's own word for "now", capitalized to stand at the start of a label.
 *
 * `Intl.RelativeTimeFormat` with `numeric: 'auto'` formats zero seconds as that word —
 * "now", "jetzt", "maintenant", "現在" — so the label costs no entry in the card's
 * translation files. Where a browser ships no relative-time data for a language the word reads
 * in English, as every `Intl` word the card writes does ({@link intlLocales}). Chromium
 * carries none for Icelandic or Nynorsk; Nynorsk then reads in Bokmål instead, and Icelandic in
 * English.
 *
 * @param locale Language code
 * @returns The capitalized word for "now"
 */
export function getNowString(locale: string): string {
  const mappedLocale = mapLocale(locale);
  let label = nowLabels.get(mappedLocale);
  if (label === undefined) {
    const format = new Intl.RelativeTimeFormat(intlLocales(mappedLocale), { numeric: 'auto' });
    const word = format.format(0, 'second');
    label = word.charAt(0).toLocaleUpperCase(format.resolvedOptions().locale) + word.slice(1);
    nowLabels.set(mappedLocale, label);
  }
  return label;
}

/**
 * A date whose browser fields read the card zone's wall clock at `date`.
 *
 * @param date - An instant
 * @returns The browser-local date with the same wall reading
 */
function browserWall(date: Date): Date {
  // eslint-disable-next-line zone/local-time -- zone: Day.js reads the browser's own fields
  return new Date(
    Zone.year(date),
    Zone.month(date),
    Zone.date(date),
    Zone.hours(date),
    Zone.minutes(date),
    Zone.seconds(date),
    Zone.milliseconds(date),
  );
}

/**
 * Get relative time string (e.g., "in 2 days")
 *
 * Day.js decides the unit and the count, by its own thresholds, in every language. Where its
 * words for them are wrong ({@link INTL_WORDED}), `Intl` writes them instead, so long as the
 * browser can write the language; Day.js's English for the same dates says which unit and count
 * it chose.
 *
 * @param date Target date
 * @param locale Language code
 * @param reference Instant to measure from; defaults to now
 * @returns Formatted relative time string
 */
export function getRelativeTimeString(date: Date, locale: string, reference?: Date): string {
  // Day.js counts seconds, minutes and hours by the time between two moments, and days, months
  // and years on the browser's wall clock. In another zone both are handed over as dates whose
  // browser fields read the zone's wall clock, so it counts the zone's calendar; below the 22
  // hours at which it turns from hours to days, the later one is the same time after the
  // earlier instead, so an hour the clocks repeat or skip still counts as the time that passed.
  if (Zone.key() === '') return wordedRelative(date, locale, reference);
  const from = reference ?? new Date();
  const wall = browserWall(from);
  const elapsed = date.getTime() - from.getTime();
  const target =
    Math.abs(elapsed) < 22 * 3_600_000 ? new Date(wall.getTime() + elapsed) : browserWall(date);
  return wordedRelative(target, locale, wall);
}

/** {@link getRelativeTimeString} on dates whose browser fields are the wall clock to count. */
function wordedRelative(date: Date, locale: string, reference?: Date): string {
  const mappedLocale = mapLocale(locale);
  // A plain identifier, because the Day.js source guard in scripts/compact-payloads.mjs admits
  // nothing else as the argument to locale().
  const dayjsLocale = DAYJS_LOCALE_NAMES[mappedLocale] ?? mappedLocale;
  const target = dayjs(date).locale(dayjsLocale);
  const own = reference ? target.from(dayjs(reference)) : target.fromNow();
  const worded = INTL_WORDED[mappedLocale];
  if (worded === undefined || !speaksRelativeTime(mappedLocale)) return own;

  const english = dayjs(date).locale(ENGLISH);
  const phrase = reference ? english.from(dayjs(reference)) : english.fromNow();
  if (FEW_SECONDS.test(phrase)) {
    // `Intl` counts no "few seconds", and a count of them would be stale by the next minute.
    return worded === 'every' ? getRelativeUnitString(0, 'second', mappedLocale, 'auto') : own;
  }
  const counted = COUNTED.exec(phrase);
  if (counted === null) return own;
  const count = counted[2] === undefined ? 1 : Number(counted[2]);
  if (worded === 'counts' && count < 2) return own;
  const unit = (counted[1] ?? counted[3]) as RelativeUnit;
  return getRelativeUnitString(
    phrase.startsWith('in ') ? count : -count,
    unit,
    mappedLocale,
    'always',
  );
}

/**
 * Languages whose relative times `Intl` words rather than Day.js, because Day.js's words are
 * wrong: `every` for every phrase, `counts` for a count of 2 or more, where Day.js's phrases for
 * one ("in a month") are right. Measured against `Intl`'s CLDR data for every card language; the
 * others read the same either way, or differ in style alone, and keep Day.js's words.
 *
 * - Arabic: one form for every count of 2 or more ("بعد 2 أيام" for "خلال يومين", "بعد 11 أيام"
 *   for "خلال 11 يومًا"), and "one second" for a few seconds.
 * - Croatian: every unit in the nominative singular ("za godina", "za 2 mjeseci").
 * - Lithuanian: "už 2 dienas" for "po 2 dienų", with no plural forms at all.
 * - Chinese: "2 天内", "within 2 days", for "2天后", "in 2 days".
 * - Icelandic, Latvian, Romanian and Serbian: a count ending in 1, and in Romanian one of 20 or
 *   more, in the wrong form ("eftir 11 dag", "pēc 21 dienām", "peste 21 zile", "пре 21 дан").
 */
export const INTL_WORDED: Readonly<Record<string, 'every' | 'counts'>> = {
  ar: 'every',
  hr: 'every',
  lt: 'every',
  'zh-cn': 'every',
  'zh-tw': 'every',
  is: 'counts',
  lv: 'counts',
  ro: 'counts',
  sr: 'counts',
  'sr-latn': 'counts',
};

/** The language Day.js's phrases are read back from. */
const ENGLISH = 'en';

/** Day.js's English for under 45 seconds, which carries no count. */
const FEW_SECONDS = /^(?:in )?a few seconds(?: ago)?$/;

/** Day.js's English for every other span: the unit, with "a" or "an" for one, else the count. */
const COUNTED =
  /^(?:in )?(?:an? (minute|hour|day|month|year)|(\d+) (minute|hour|day|month|year)s)(?: ago)?$/;

const speaking = intlCache<string, boolean>();

/**
 * Whether the browser can write relative times in a language, rather than in English. Kept until
 * Home Assistant's polyfill learns a language (`forgetIntlFormats`).
 *
 * @param language A tag {@link mapLocale} returns
 * @returns True where `Intl.RelativeTimeFormat` has the language
 */
function speaksRelativeTime(language: string): boolean {
  let speaks = speaking.get(language);
  if (speaks === undefined) {
    speaks = intlSpeaks(Intl.RelativeTimeFormat, language);
    speaking.set(language, speaks);
  }
  return speaks;
}

/**
 * Languages whose Day.js locale goes by a different name than their language tag.
 *
 * Day.js names the Serbian scripts the opposite way round from BCP 47: its `sr` locale is
 * Latin and its Cyrillic one is `sr-cyrl`, where `Intl` and Home Assistant read a bare `sr`
 * as Cyrillic and write Latin as `sr-Latn`. {@link mapLocale} returns the language tag,
 * which `Intl` gets as it is; only the Day.js call is told the other name. Passing `sr`
 * straight to Day.js would give Cyrillic users Latin relative times, with every other
 * string on the card still in Cyrillic.
 */
const DAYJS_LOCALE_NAMES: Record<string, string> = {
  sr: 'sr-cyrl',
  'sr-latn': 'sr',
};

/**
 * Map a Home Assistant or card language to the language tag relative times are formatted in.
 *
 * @param locale Language code, in any casing
 * @returns A tag in `supportedLocales`, or English; Day.js may know it by another name
 *   ({@link DAYJS_LOCALE_NAMES})
 */
function mapLocale(locale: string): string {
  const lowerLocale = locale.toLowerCase();

  // These keep their second subtag, because it changes the script rather than only the region.
  if (lowerLocale === 'zh-cn' || lowerLocale === 'zh-tw' || lowerLocale === 'sr-latn') {
    return lowerLocale;
  }

  const baseLocale = lowerLocale.split('-')[0];

  // Once renamed through DAYJS_LOCALE_NAMES, must match the imported locales, or dayjs falls
  // back to English relative times.
  const supportedLocales = [
    'ar',
    'bg',
    'ca',
    'cs',
    'da',
    'de',
    'el',
    'en',
    'es',
    'et',
    'eu',
    'fi',
    'fr',
    'he',
    'hr',
    'hu',
    'is',
    'it',
    'ja',
    'ko',
    'lt',
    'lv',
    'nb',
    'nl',
    'nn',
    'pl',
    'pt',
    'ro',
    'ru',
    'sk',
    'sl',
    'sr',
    'sr-latn',
    'sv',
    'th',
    'tr',
    'uk',
    'vi',
    'zh-cn',
    'zh-tw',
  ];

  return supportedLocales.includes(baseLocale) ? baseLocale : DEFAULT_LANGUAGE;
}
