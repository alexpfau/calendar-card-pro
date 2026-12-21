import * as Zone from './zone';
/**
 * The card's week, as Home Assistant sets it: which days are the weekend, and which day the
 * week starts on. One resolver for every surface that asks: the calendar's weekend colors and
 * shading and its `days_of_week` filter, the editor's Split review, and the to-do date menu's
 * This Weekend and Next Week, which `todos.js` takes from the card through its kit
 * (`TodoHost.weekendDays`, `TodoHost.firstDayOfWeek`) rather than deciding for itself.
 *
 * Imports nothing, so the editor can take it without the card translations and Day.js
 * locales `utils/format.ts` brings, which is why it lives apart from that module. The card's
 * own `language` option is never consulted here: it decides how a date is worded, not which
 * days the home's week holds.
 */

/**
 * CLDR weekend days for every country Home Assistant accepts whose weekend is not Saturday
 * and Sunday, keyed by the ISO 3166-1 alpha-2 code `hass.config.country` holds. Day
 * numbers are this module's own, where 0 is Sunday.
 *
 * This is the table the card reads first, because CLDR defines the weekend per territory,
 * not per language. A language can only stand for one of the countries that speak it —
 * `en` resolves to the United States and `ar` to Egypt — so through
 * {@link WEEKEND_BY_LOCALE} alone an English-speaking home in Israel gets Saturday and
 * Sunday, an Arabic-speaking one in Morocco gets Friday and Saturday, and Afghanistan's
 * Thursday–Friday weekend cannot be reached at all.
 *
 * Saturday and Sunday is the CLDR majority, so only exceptions are listed, and a table
 * rather than a call into `Intl` for the same reasons as {@link WEEKEND_BY_LOCALE}. The
 * input domain is closed here too, because Home Assistant accepts a country only from its
 * own list of ISO 3166-1 codes. Exported so that `tests/weekend-locale.test.ts` can pin
 * it by value against the runtime's CLDR over every one of those codes, which fails on a
 * missing exception and on an unexplained entry alike.
 */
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

/**
 * CLDR weekend days for every Home Assistant frontend language whose weekend is not
 * Saturday and Sunday. Day numbers are this module's own, where 0 is Sunday.
 *
 * The fallback, read only for a home with no country set. CLDR resolves a bare language
 * to a single territory, which is why {@link WEEKEND_BY_COUNTRY} comes first.
 *
 * Saturday and Sunday is the CLDR majority, so only exceptions are listed. Lookup is
 * full tag first, then base language, then the default — the same three steps, and for
 * the same reason, as the `FIRST_DAY_BY_LOCALE` table further down this file. No language
 * currently needs a regional entry the way `en-gb` does there: every listed language is
 * shipped without a regional variant, and every variant Home Assistant does ship
 * (`en-GB`, `es-419`, `pt-BR`, `sr-Latn`, `zh-Hans`, `zh-Hant`) inherits a base whose
 * weekend is already the default.
 *
 * A table rather than `Intl.Locale.prototype.getWeekInfo` for the three reasons given on
 * that table: the API is ES2020+ against an ES2017 target, its spelling varies
 * by engine — Node 22 exposes only the older `weekInfo` getter where Node 25 also has the
 * method, and browsers differ the same way — and the input domain is closed, because the
 * value reaching it is always a language Home Assistant ships.
 * `tests/weekend-locale.test.ts` pins every entry against the runtime's own CLDR, so the
 * table cannot silently drift.
 */
export const WEEKEND_BY_LOCALE: Readonly<Record<string, readonly number[]>> = {
  ar: [5, 6],
  fa: [5],
  he: [5, 6],
  hi: [0],
  ml: [0],
  ta: [0],
  te: [0],
};

/** Saturday and Sunday, which is what CLDR says for all but a handful of countries. */
const DEFAULT_WEEKEND_DAYS: readonly number[] = [0, 6];

/**
 * The parts of Home Assistant the week is resolved from: the home's country, and the frontend
 * language and first weekday.
 *
 * Declared here rather than picked from `config/types.ts` so this module imports nothing, but
 * Home Assistant's own `hass` satisfies it, and every caller hands over `hass` itself, so none
 * can thread one setting while forgetting the other. Both members are optional, which makes
 * this a weak type: passing `hass.locale` here, the way callers did when the language was the
 * only input, is a compile error rather than a silent Saturday and Sunday.
 */
export interface WeekHome {
  readonly config?: { readonly country?: string | null };
  readonly locale?: { readonly language?: string; readonly first_weekday?: string };
}

/**
 * Which days of the week count as the weekend in a Home Assistant home.
 *
 * Resolved in three steps, each consulted only when the one before it has nothing to say:
 *
 * 1. The country set in Home Assistant, looked up in {@link WEEKEND_BY_COUNTRY}. A country
 *    that is set is final. One the table does not list has a Saturday–Sunday weekend, so
 *    falling through to the language there would hand Egypt's Friday and Saturday to a
 *    Moroccan home running Home Assistant in Arabic.
 * 2. Home Assistant's language, looked up in {@link WEEKEND_BY_LOCALE}, for a home with
 *    no country set.
 * 3. Saturday and Sunday, which is also the answer before `hass` has arrived.
 *
 * The card's own `language` option is deliberately not consulted, for exactly the reason
 * {@link getFirstDayOfWeek} gives: that option picks a translation, and it doubles as the
 * fallback for the Home Assistant languages the card has no translation for, so it says
 * nothing reliable about the user's region. A German household running the card in
 * English still has a Saturday–Sunday weekend, and an Israeli one running it in German
 * still has a Friday–Saturday one.
 *
 * @param hass Home Assistant, or the part of it holding the country and the language
 * @returns Day numbers (0 = Sunday), Saturday and Sunday when neither setting says otherwise
 */
export function getWeekendDays(hass?: WeekHome | null): readonly number[] {
  const country = hass?.config?.country;

  if (country) {
    return WEEKEND_BY_COUNTRY[country.toUpperCase()] ?? DEFAULT_WEEKEND_DAYS;
  }

  const tag = hass?.locale?.language;

  if (!tag) {
    return DEFAULT_WEEKEND_DAYS;
  }

  const key = tag.toLowerCase();

  return WEEKEND_BY_LOCALE[key] ?? WEEKEND_BY_LOCALE[key.split('-')[0]] ?? DEFAULT_WEEKEND_DAYS;
}

/**
 * Check whether a date falls on a weekend.
 *
 * Resolved from Home Assistant's country, or its language when no country is set, rather
 * than fixed at Saturday and Sunday, which was wrong for every Friday–Saturday and
 * Sunday-only region. This is still the card's **one** answer to the question, and it is
 * read by two features that have to agree: the weekend day-header colors and shading, and
 * the per-calendar `days_of_week` filter. Were the filter region-aware while the colors
 * were not, a Friday in a Friday–Saturday weekend would be filtered as a weekend day and
 * colored as a weekday — two visible answers to one question on the same row.
 *
 * Lives here rather than beside its first caller in `rendering/leaves.ts` for that reason:
 * `leaves.ts` imports `utils/events.ts`, so the filter could not have reached it without
 * a cycle, and a second copy is what this comment exists to prevent.
 *
 * `hass` is optional, and omitting it answers for Saturday and Sunday. That is the
 * fallback rather than a second definition: every production caller hands Home Assistant
 * itself through, and the default is what a card renders with before `hass` has been set.
 *
 * @param date Date to check
 * @param hass Home Assistant, whose country and language decide which days count
 * @returns True when the date falls on a weekend day for that home
 */
export function isWeekendDate(date: Date, hass?: WeekHome | null): boolean {
  return getWeekendDays(hass).includes(Zone.day(date));
}

/**
 * Weekday names as Home Assistant stores them in `locale.first_weekday`, ordered so the
 * array index is already the day number the card uses (0 = Sunday).
 */
const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/**
 * CLDR first day of week for every Home Assistant frontend language whose week does not
 * start on Monday, plus the regional variants that must not inherit their base language.
 *
 * Monday is the CLDR default, so only exceptions are listed. Lookup is full tag first,
 * then base language, then Monday — which is why `en-gb` and `zh-hans` need explicit
 * Monday entries: their base languages (`en`, `zh-Hant`) start on Sunday.
 *
 * This is a table rather than a call into `Intl.Locale.prototype.getWeekInfo` for three
 * reasons: that API is ES2020+ and the project targets ES2017, its availability varies by
 * engine — Node 22 exposes only the older `weekInfo` getter while Node 24 and later also
 * have the `getWeekInfo()` method, and browsers differ the same
 * way — and the input domain here is closed, because `hass.locale.language` is always one
 * of the languages Home Assistant ships. Home Assistant itself hits this and falls back to
 * a third-party package. `tests/first-day-of-week-locale.test.ts` pins every entry
 * below against CLDR, so the table cannot silently drift.
 */
export const FIRST_DAY_BY_LOCALE: Readonly<Record<string, number>> = {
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

/**
 * Resolve the first day of the week implied by a language tag.
 *
 * @param tag BCP 47 language tag, in any casing
 * @returns Day number (0 = Sunday), defaulting to Monday for unlisted languages
 */
function getFirstDayForLocale(tag: string): number {
  const key = tag.toLowerCase();
  return FIRST_DAY_BY_LOCALE[key] ?? FIRST_DAY_BY_LOCALE[key.split('-')[0]] ?? 1;
}

/**
 * Get first day of week based on config and the user's Home Assistant locale.
 *
 * `'system'` mirrors Home Assistant's own `firstWeekdayIndex()`: an explicit weekday in the
 * user's Home Assistant profile wins, and only when that is left at its `language` default
 * does the language itself decide.
 *
 * The card's own `language` option is deliberately *not* consulted. That option picks which
 * translation to display, and it doubles as the fallback for the 30-odd Home Assistant
 * languages the card has no translation for, so it says nothing reliable about which day the
 * user's week starts on.
 *
 * @param firstDayConfig Configuration setting for first day of week
 * @param hassLocale Home Assistant locale, the authoritative source for `'system'`
 * @returns Day number (0 = Sunday, 1 = Monday, ... 6 = Saturday)
 */
export function getFirstDayOfWeek(
  firstDayConfig: 'sunday' | 'monday' | 'system',
  hassLocale?: WeekHome['locale'],
): number {
  if (firstDayConfig === 'sunday') return 0;
  if (firstDayConfig === 'monday') return 1;

  const explicit = WEEKDAY_NAMES.indexOf(hassLocale?.first_weekday ?? '');
  if (explicit !== -1) return explicit;

  return hassLocale?.language ? getFirstDayForLocale(hassLocale.language) : 1;
}
