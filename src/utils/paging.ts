/**
 * Paging through dates: which days a page covers, where the arrows lead, and what the
 * toolbar calls a page: the month it starts in, and the dates it covers.
 *
 * Pure and free of Lit, the DOM and the card, so every rule can be tested against a fixed
 * `now`. Every date here is a local calendar day at midnight, built from local fields, so a
 * page that crosses a daylight-saving change is still a whole number of calendar days long.
 *
 * A page is a start day and a length. Home is the page the card opens with: its configured
 * window, or, while column or grid view drops columns to fit the card, the slice of that
 * window the card draws, which starts at today when it can. The arrows move by exactly the
 * days on screen, so pages join up with no gap and no overlap, except on a layout that pages
 * through weeks (`pagesByWeek`), whose pages walk each week's window and leap the days between.
 */

import { addDays, getCalendarDayDiff, getLocalDateKey, parseAllDayDate, startOfDay } from './dates';
import { isWeekRelative, parseStartDateExpression } from './start-date';
import * as Zone from './zone';
import { intlCache, intlLocales, utcCalendarDay } from '../translations/intl-locales';
import * as Localize from '../translations/localize';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** A run of whole calendar days. */
export interface PageRange {
  /** The first day, at local midnight. */
  start: Date;
  /** How many days the page covers, at least one. */
  days: number;
}

//-----------------------------------------------------------------------------
// PAGE KEYS
//-----------------------------------------------------------------------------

/**
 * A page start as the card keeps it: the day's local date key.
 *
 * @param date - Page start
 * @returns `YYYY-MM-DD`
 */
export function pageKey(date: Date): string {
  return getLocalDateKey(date);
}

/**
 * The page start a key names.
 *
 * @param key - `YYYY-MM-DD`
 * @returns Local midnight of that day
 */
export function pageStart(key: string): Date {
  return parseAllDayDate(key);
}

/**
 * A day kept by its date, as a week in view is by its first one: the same day still where the card draws
 * in another time zone, in which it begins at another moment.
 */
export class KeptDay {
  private _key: string | null = null;
  private _start: Date | null = null;
  private _zone = Zone.currentRevision();

  /** When it begins where the card draws now, the same object until that changes; null while none is kept. */
  get day(): Date | null {
    if (this._key !== null && this._zone !== Zone.currentRevision()) {
      this._start = pageStart(this._key);
      this._zone = Zone.currentRevision();
    }
    return this._start;
  }

  set day(day: Date | null) {
    this._key = day && pageKey(day);
    this._start = day;
    this._zone = Zone.currentRevision();
  }
}

//-----------------------------------------------------------------------------
// PAGES
//-----------------------------------------------------------------------------

/**
 * How many days one page covers: every configured day, or the day columns drawn while
 * column or grid view drops some to fit the card's width.
 *
 * @param daysToShow - `days_to_show`
 * @param shownColumns - Day columns drawn, `0` for as many as there are days (and in list view)
 * @returns Days per page, at least one
 */
export function pageSpan(daysToShow: number, shownColumns: number): number {
  const configured = Math.max(1, Math.floor(daysToShow) || 1);
  return shownColumns > 0 && shownColumns < configured ? shownColumns : configured;
}

/**
 * The page the card opens with.
 *
 * With every configured day drawn it is the configured window. With fewer columns drawn it
 * is the slice the card draws there: from today when today is in the window, held inside
 * the window at either end. That is the rule `visibleDayWindowStart` applies to the drawn
 * days, written here over dates so a page can be named before anything is drawn.
 *
 * @param windowStart - First day of the configured window
 * @param daysToShow - `days_to_show`
 * @param shownColumns - Day columns drawn, `0` for as many as there are days
 * @param now - The current moment
 * @returns Home
 */
export function homeRange(
  windowStart: Date,
  daysToShow: number,
  shownColumns: number,
  now: Date,
): PageRange {
  const start = startOfDay(windowStart);
  const configured = Math.max(1, Math.floor(daysToShow) || 1);
  const days = pageSpan(configured, shownColumns);
  if (days === configured) return { start, days };

  const fromStart = getCalendarDayDiff(start, startOfDay(now));
  const offset = Math.min(Math.max(fromStart, 0), configured - days);
  return { start: addDays(start, offset), days };
}

/**
 * The day a page is named by: the one its list starts from, which is its first day, or its
 * last for a list read latest first.
 *
 * @param range - The page
 * @param latestFirst - Whether the list starts from the most recent day
 * @returns Midnight that day
 */
export function leadingDay(range: PageRange, latestFirst = false): Date {
  return latestFirst ? addDays(range.start, range.days - 1) : startOfDay(range.start);
}

/**
 * The page before or after one, as long as it is.
 *
 * @param start - First day of the current page
 * @param days - Days per page
 * @param direction - `-1` for the previous page, `1` for the next
 * @returns First day of the page reached
 */
export function stepPage(start: Date, days: number, direction: -1 | 1): Date {
  return addDays(start, direction * days);
}

/**
 * The page that holds a day, lined up with home, so a card that pages by weeks lands on the
 * week the day falls in rather than on a week starting that day.
 *
 * @param date - Any moment on the day wanted
 * @param home - The page the card opens with
 * @param days - Days per page
 * @returns First day of the page holding `date`
 */
export function pageContaining(date: Date, home: PageRange, days: number): Date {
  const span = Math.max(1, days);
  const offset = getCalendarDayDiff(home.start, startOfDay(date));
  return addDays(home.start, Math.floor(offset / span) * span);
}

/**
 * Whether a layout pages through weeks: one whose window starts on a week-relative day
 * (`start_of_week`, `start_of_week+1`, …) and shows fewer than seven days. Its pages stay inside
 * that window, so a Monday-to-Friday card is followed by the next Monday-to-Friday rather than
 * by Saturday (`weekPageStep`). A malformed expression, or one past the dates a `Date` holds,
 * opens on today instead, and does not.
 *
 * @param startDate - The configured `start_date`
 * @param daysToShow - Days the layout shows
 * @param firstDayOfWeek - The week's first day, 0 for Sunday, as the start date resolves with it
 * @param now - The moment the start date is resolved against
 * @returns True when the pages walk the week's window
 */
export function pagesByWeek(
  startDate: unknown,
  daysToShow: number,
  firstDayOfWeek: number,
  now = new Date(),
): boolean {
  return (
    typeof startDate === 'string' &&
    isWeekRelative(startDate) &&
    pageSpan(daysToShow, 0) < 7 &&
    resolves(parseStartDateExpression(startDate, firstDayOfWeek, now))
  );
}

/** Whether a parsed start date is a real day, which an offset too far for a `Date` is not. */
function resolves(parsed: ReturnType<typeof parseStartDateExpression>): boolean {
  return parsed.kind === 'ok' && !isNaN(parsed.date.getTime());
}

/**
 * Whether a day is one of a weekly window's, in whichever week it falls.
 *
 * @param date - Any moment on the day
 * @param window - Any one of the weekly windows
 * @returns True when the day is inside a window rather than between two
 */
export function inWeekWindow(date: Date, window: PageRange): boolean {
  const into = ((getCalendarDayDiff(startOfDay(window.start), startOfDay(date)) % 7) + 7) % 7;
  return into < window.days;
}

/**
 * Where a day falls among the weekly windows: the first day of the window that holds it, and
 * how many days past that first day the day is. The windows recur every seven days from any one
 * of them, so a window may cross the first weekday, as `start_of_week+5` does. A day between two
 * windows goes to the one in its own week, which starts on `firstDayOfWeek`: to the next window,
 * a negative offset, where the previous one ended before that week began, and otherwise to the
 * previous one, an offset of the window's length or more.
 */
function weekPlace(
  date: Date,
  window: PageRange,
  firstDayOfWeek: number,
): { first: Date; offset: number } {
  const day = startOfDay(date);
  const into = ((getCalendarDayDiff(startOfDay(window.start), day) % 7) + 7) % 7;
  let first = addDays(day, -into);
  if (into >= window.days) {
    const weekday = ((firstDayOfWeek % 7) + 7) % 7;
    const weekStart = addDays(day, -((Zone.day(day) - weekday + 7) % 7));
    if (getCalendarDayDiff(addDays(first, window.days - 1), weekStart) > 0) {
      first = addDays(first, 7);
    }
  }
  return { first, offset: getCalendarDayDiff(first, day) };
}

/**
 * The page of a window walked by `span` days from its first day that holds a day `offset` days
 * past that first day: the first page for a day before the window, the last for one after it.
 * With `even` pages the last one ends with the window, `days - span`, so it is as long as the others
 * and shares days with the one before it where the window is no whole number of pages.
 */
function windowPage(offset: number, days: number, span: number, even = false): number {
  if (offset < 0) return 0;
  const page = Math.floor(Math.min(offset, days - 1) / span) * span;
  return even ? Math.min(page, days - span) : page;
}

/** Days per page of a weekly window: the days drawn, never more than the window holds. */
function weekSpan(window: PageRange, columns: number): number {
  return Math.max(1, Math.min(Math.floor(columns) || 1, window.days));
}

/**
 * The page a layout that pages through weeks opens with: the page of its configured window
 * that holds today, the window walked from its first day by the days drawn, or the window's
 * first or last page when today falls before or after it. With every day drawn, the window.
 *
 * @param window - The configured window: its first day and the days the layout shows
 * @param columns - Days drawn on a page, the window's days when every one is drawn
 * @param now - The current moment
 * @param even - Whether pages are all as long, the last ending with the window (`windowPage`)
 * @returns Home
 */
export function homeWeekPage(
  window: PageRange,
  columns: number,
  now: Date,
  even = false,
): PageRange {
  const span = weekSpan(window, columns);
  const first = startOfDay(window.start);
  const start = addDays(
    first,
    windowPage(getCalendarDayDiff(first, startOfDay(now)), window.days, span, even),
  );
  return { start, days: Math.min(span, window.days - getCalendarDayDiff(first, start)) };
}

/**
 * The page of the weekly windows that holds a day: in the window of the day's own week, walked
 * from its first day by the days drawn, so a Monday-to-Friday window two days at a time has the
 * pages Monday, Wednesday and Friday. A day the window leaves out falls to that window's first
 * page when it comes before the window, and to its last when it comes after.
 *
 * @param date - Any moment on the day wanted
 * @param window - Any one of the weekly windows: its first day and the days the layout shows
 * @param columns - Days drawn on a page
 * @param firstDayOfWeek - The week's first day, 0 for Sunday
 * @param even - Whether pages are all as long, the last ending with the window (`windowPage`)
 * @returns First day of the page holding `date`
 */
export function weekPageStart(
  date: Date,
  window: PageRange,
  columns: number,
  firstDayOfWeek: number,
  even = false,
): Date {
  const { first, offset } = weekPlace(date, window, firstDayOfWeek);
  return addDays(first, windowPage(offset, window.days, weekSpan(window, columns), even));
}

/**
 * Whether a page of days that slide, starting on a day of its week's window, runs on past the window's end:
 * as the last page of a working week does once the card draws more days than it did.
 *
 * @param date - The page's first day
 * @param window - Where the window shows the first week
 * @param columns - The days the grid draws side by side
 * @param firstDayOfWeek - The weekday a week starts on (0 = Sunday)
 * @returns True where it starts in the window and ends after it
 */
export function weekPageOverruns(
  date: Date,
  window: PageRange,
  columns: number,
  firstDayOfWeek: number,
): boolean {
  const { offset } = weekPlace(date, window, firstDayOfWeek);
  return offset >= 0 && offset < window.days && offset + weekSpan(window, columns) > window.days;
}

/**
 * How many days a page of the weekly windows covers: the days drawn, or fewer on the page the
 * window's end cuts short, so a day past the window never appears. A page that does not start
 * inside a window, which a change of first weekday can leave behind, covers the days drawn.
 *
 * @param start - First day of the page
 * @param window - Any one of the weekly windows
 * @param columns - Days drawn on a page
 * @param firstDayOfWeek - The week's first day, 0 for Sunday
 * @returns Days the page covers, at least one
 */
export function weekPageDays(
  start: Date,
  window: PageRange,
  columns: number,
  firstDayOfWeek: number,
): number {
  const span = weekSpan(window, columns);
  const { offset } = weekPlace(start, window, firstDayOfWeek);
  return offset >= 0 && offset < window.days ? Math.min(span, window.days - offset) : span;
}

/**
 * The page before or after one, walking the weekly windows by the days drawn. Forward moves
 * past the page's last day, or from the page that reaches the window's end to the next
 * window's first day; back moves by the days drawn, never before the window's first day, or
 * from the window's first page to the previous window's last. Nothing inside a window is
 * skipped and the days between windows never appear; with every day drawn each window is one
 * page, so the arrows move a week at a time.
 *
 * A page that does not start on the walk, as a change of width leaves one, moves by the days
 * drawn from where it is, and stays inside its window.
 *
 * @param start - First day of the current page
 * @param window - Any one of the weekly windows
 * @param columns - Days drawn on a page
 * @param firstDayOfWeek - The week's first day, 0 for Sunday
 * @param direction - `-1` for the previous page, `1` for the next
 * @param even - Whether pages are all as long, the last ending with the window (`windowPage`)
 * @returns First day of the page reached
 */
export function weekPageStep(
  start: Date,
  window: PageRange,
  columns: number,
  firstDayOfWeek: number,
  direction: -1 | 1,
  even = false,
): Date {
  const span = weekSpan(window, columns);
  const last = windowPage(window.days - 1, window.days, span, even);
  const { first, offset } = weekPlace(start, window, firstDayOfWeek);
  if (direction > 0) {
    if (offset < 0) return first;
    if (even)
      return offset < last ? addDays(first, Math.min(offset + span, last)) : addDays(first, 7);
    const next = offset + span;
    return next < window.days ? addDays(first, next) : addDays(first, 7);
  }
  if (offset <= 0) return addDays(first, last - 7);
  if (offset >= window.days) return addDays(first, last);
  // The last of even pages comes after the page the walk reaches before it, not a whole page back.
  if (even && offset === last) return addDays(first, Math.floor((last - 1) / span) * span);
  return addDays(first, Math.max(offset - span, 0));
}

/**
 * Whether a page covers a day.
 *
 * @param range - The page
 * @param date - Any moment on the day
 * @returns True when the day is one of the page's
 */
export function rangeContains(range: PageRange, date: Date): boolean {
  const offset = getCalendarDayDiff(range.start, startOfDay(date));
  return offset >= 0 && offset < range.days;
}

/**
 * The month a page mostly shows: the one holding the most of its days, which is the month a
 * month grid names, since its first row often starts in the month before and its last ends in
 * the month after. A tie goes to the month of its middle day, day 21 of a grid's 42.
 *
 * @param range - The page
 * @returns The first day of that month, at local midnight
 */
export function majorityMonth(range: PageRange): Date {
  const days = Math.max(1, Math.floor(range.days));
  return mostDays(range.start, days, addDays(range.start, Math.floor(days / 2)));
}

/** Less of a day than a scroll by one pixel shows, in {@link monthInView}. */
const NO_DAY = 0.05;

/**
 * The month most of the days in view belong to, in weeks scrolled by hand: a row partly in view counts
 * by as much as is seen of it. On a tie the month named before stays, so the name never goes back and
 * forth.
 *
 * @param top - The first day of the first week in view, wholly or in part
 * @param into - How much of that week is scrolled past, from 0 up to 1
 * @param weeks - How many weeks are in view
 * @param named - Any day of the month named before
 * @returns The first day of the month
 */
export function monthInView(top: Date, into: number, weeks: number, named: Date): Date {
  const last = Math.ceil(into + weeks) - 1;
  const seen = (week: number): number => Math.min(week + 1, into + weeks) - Math.max(week, into);
  return mostDays(top, 7 * (last + 1), named, (day) => seen(Math.floor(day / 7)));
}

/**
 * The month with the most of some days.
 *
 * @param start - The first of them
 * @param days - How many
 * @param stays - Any day of the month that wins a tie
 * @param share - How much each counts, by its number from 0
 * @returns The first day of that month, at local midnight
 */
function mostDays(
  start: Date,
  days: number,
  stays: Date,
  share: (day: number) => number = () => 1,
): Date {
  const counts = new Map<number, number>();
  const monthOf = (day: Date): number => Zone.year(day) * 12 + Zone.month(day);
  for (let i = 0; i < days; i++) {
    const month = monthOf(addDays(start, i));
    counts.set(month, (counts.get(month) ?? 0) + share(i));
  }
  const most = Math.max(...counts.values());
  const own = monthOf(stays);
  const month =
    (counts.get(own) ?? 0) >= most - NO_DAY
      ? own
      : [...counts].find(([, count]) => count === most)![0];
  return Zone.at(Math.floor(month / 12), month % 12, 1);
}

//-----------------------------------------------------------------------------
// WORDS
//-----------------------------------------------------------------------------

const dateFormats = intlCache<string, Intl.DateTimeFormat>();

/**
 * A cached date format for a language and a set of fields. It reads its days in UTC: hand it
 * `utcCalendarDay`'s, so it names the same day after the device's zone changes.
 *
 * @param language - Card language
 * @param withYear - Whether the year is part of it
 * @param withWeekday - Whether the weekday is part of it
 * @returns The format
 */
function dateFormat(
  language: string,
  withYear: boolean,
  withWeekday: boolean,
): Intl.DateTimeFormat {
  const key = `${language}|${withYear ? 'y' : ''}|${withWeekday ? 'w' : ''}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(intlLocales(language), {
      ...(withWeekday ? { weekday: 'short' as const } : {}),
      month: 'short',
      day: 'numeric',
      ...(withYear ? { year: 'numeric' as const } : {}),
      timeZone: 'UTC',
    });
    dateFormats.set(key, format);
  }
  return format;
}

/**
 * The year whose New Year's Day is nearest to a moment: this one until the start of July, the
 * next one from then on.
 *
 * @param now - The current moment
 * @returns That year
 */
function nearestNewYear(now: Date): number {
  const year = Zone.year(now);
  const sinceThis = now.getTime() - Zone.at(year, 0, 1).getTime();
  const untilNext = Zone.at(year + 1, 0, 1).getTime() - now.getTime();
  return sinceThis <= untilNext ? year : year + 1;
}

/**
 * Name a page in the card's language: "Oct 27 – Nov 2", or "Tue, Oct 27" for a single day.
 *
 * The year is named only where it is not the one the reader assumes. A page in the current
 * year goes without it. So does a page across the turn of the year nearest today, which
 * reads as that turn: the last week of December in late autumn, the first week of January
 * all spring. Any other page names its year, once, at its end ("Mar 1 – 7, 2027", "Dec 28 –
 * Jan 3, 2027"). The toolbar's month heading names a page by its first month; this is its
 * tooltip, and what assistive technology hears.
 *
 * `Intl` rather than the card's own month names, because it knows each language's order and
 * range punctuation ("27. Okt. – 2. Nov.", "27 באוק׳–2 בנוב׳"), and it costs the card's
 * translation files nothing. A page across a turn of the year is joined by hand, from each day
 * and the language's own separator, because `formatRange` names both years of such a range
 * whatever its options say.
 *
 * @param range - The page
 * @param language - Card language
 * @param now - The current moment, which decides whether the year is named
 * @param weekdays - Whether both ends of several days name their weekday, "Wed, Dec 23 – Wed,
 *   Jan 6", as an event's days do and a page's don't
 * @returns The page's name
 */
export function rangeLabel(
  range: PageRange,
  language: string,
  now: Date,
  weekdays = false,
): string {
  const start = startOfDay(range.start);
  const end = addDays(start, Math.max(1, range.days) - 1);
  const year = Zone.year(now);

  if (range.days <= 1) {
    return dateFormat(language, Zone.year(start) !== year, true).format(utcCalendarDay(start));
  }

  if (Zone.year(start) === Zone.year(end)) {
    const format = dateFormat(language, Zone.year(start) !== year, weekdays) as RangeFormat;
    const separator = rangeSeparator(dateFormat(language, false, false) as RangeFormat);
    return typeof format.formatRange === 'function'
      ? format.formatRange(utcCalendarDay(start), utcCalendarDay(end))
      : `${format.format(utcCalendarDay(start))}${separator}${format.format(utcCalendarDay(end))}`;
  }

  const withYear = Zone.year(end) !== nearestNewYear(now);
  const startFormat = dateFormat(language, false, weekdays);
  const endFormat = dateFormat(language, withYear, weekdays);
  const separator = rangeSeparator(dateFormat(language, false, false) as RangeFormat);
  return `${startFormat.format(utcCalendarDay(start))}${separator}${endFormat.format(utcCalendarDay(end))}`;
}

/**
 * `Intl.DateTimeFormat` with its range methods, which are ES2021: beyond the library this
 * project types against, and older than the browsers the bundle already requires.
 */
type RangeFormat = Intl.DateTimeFormat & {
  formatRange?: (from: Date, to: Date) => string;
  formatRangeToParts?: (from: Date, to: Date) => Array<{ value: string; source?: string }>;
};

const separators = new WeakMap<Intl.DateTimeFormat, string>();

/**
 * The text a language puts between the two ends of a range: " – " in English, "–" in Hebrew,
 * "~" in Korean.
 *
 * Read off a range across two months of one year: the text between the last part of its start
 * and the first of its end. Some languages end every date with a suffix that `formatRange`
 * writes once for both ends — Korean's "일", Hungarian's "." — so it opens that text and
 * closes the range; it belongs to the date, which `format` writes in full, and is taken off.
 *
 * @param format - The format the range is written in
 * @returns The separator, or " – " where the browser cannot say
 */
function rangeSeparator(format: RangeFormat): string {
  let separator = separators.get(format);
  if (separator === undefined) {
    const parts =
      typeof format.formatRangeToParts === 'function'
        ? format.formatRangeToParts(
            new Date(Date.UTC(2000, 0, 31, 12)),
            new Date(Date.UTC(2000, 1, 1, 12)),
          )
        : [];
    const lastStart = parts.map((part) => part.source).lastIndexOf('startRange');
    const firstEnd = parts.findIndex((part) => part.source === 'endRange');
    const lastEnd = parts.map((part) => part.source).lastIndexOf('endRange');
    const join = (from: number, to: number) =>
      parts
        .slice(from, to)
        .map((part) => part.value)
        .join('');
    const between = lastStart >= 0 && firstEnd > lastStart ? join(lastStart + 1, firstEnd) : '';
    const suffix = lastEnd >= 0 ? join(lastEnd + 1, parts.length) : '';
    const trimmed = suffix && between.startsWith(suffix) ? between.slice(suffix.length) : between;
    separator = trimmed || ' – ';
    separators.set(format, separator);
  }
  return separator;
}

/** How the month heading names a month: in full, or by the card's own short name for it. */
export type MonthForm = 'long' | 'short';

/** The same, or the short form without its year, where a control beside it leaves no room for it. */
export type HeadingForm = MonthForm | 'bare';

/**
 * The format `monthHeading` writes, `Intl`'s month and year in the card's language.
 *
 * @param language - Card language
 * @param form - The month in full or short
 * @returns The format
 */
function monthFormat(language: string, form: MonthForm): Intl.DateTimeFormat {
  return cachedFormat(`${language}|month|${form}`, language, { month: form, year: 'numeric' });
}

/**
 * A format of the card's in UTC, made once per key and emptied with every other `Intl` cache.
 *
 * @param key - What the format is cached under
 * @param language - Card language
 * @param options - What it writes
 * @returns The format
 */
function cachedFormat(
  key: string,
  language: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(intlLocales(language), { ...options, timeZone: 'UTC' });
    dateFormats.set(key, format);
  }
  return format;
}

/**
 * The month's name as it stands on its own, where a month heading's `Intl` wrote it as a date
 * does: "listopad" where it wrote "listopada", "gener" where it wrote "de gener".
 *
 * Home Assistant's `Intl` polyfill (formatjs 7, which it installs where the browser has no data
 * for its language) writes a month and year with the month's form inside a date, the genitive in
 * Catalan, Czech, Greek, Finnish, Croatian, Lithuanian, Polish, Russian, Slovak and Ukrainian:
 * "Ноября 2026 г.". The browser's own `Intl`, and formatjs 8, write the form that stands on its
 * own. Both forms are asked of the same `Intl`, at the width the heading used, which is not
 * always the width asked for: Czech's short heading names the month in full.
 *
 * Only what the browser's own `Intl` never writes is replaced, so a heading it writes is left
 * byte for byte. A full name written as a date writes it takes the standalone form; where the
 * browser's own `Intl` writes such a heading, the two are one word, up to the capital a heading
 * gets anyway. A short name only where the form inside a date is the standalone one with a
 * preposition before it, as Catalan's "de gen." is: German's "Jan.", Greek's "Μαΐ" and
 * Vietnamese's "thg 1" are short forms inside a date that the browser writes in a heading too. A
 * month written as a number is left as it is, as is one `Intl` does not name on its own.
 *
 * @param written - The month as the heading's `Intl` wrote it
 * @param day - The day, as a UTC calendar day
 * @param language - Card language
 * @returns The month to write
 */
function standaloneMonth(written: string, day: Date, language: string): string {
  if (!/\p{L}/u.test(written)) return written;
  const month = (options: Intl.DateTimeFormatOptions) =>
    cachedFormat(`${language}|${JSON.stringify(options)}`, language, options)
      .formatToParts(day)
      .find((part) => part.type === 'month')?.value ?? '';
  for (const width of ['long', 'short'] as const) {
    if (written !== month({ day: 'numeric', month: width })) continue;
    const alone = month({ month: width });
    if (!alone) return written;
    if (width === 'long') return alone;
    return alone !== written && written.endsWith(alone) ? alone : written;
  }
  return written;
}

/**
 * The card's short names of the months, as its days write them under their numbers: "Dez", not the
 * "Dez." a date of the browser's writes. A dot that ends one is left off, and those inside one stay.
 *
 * @param language - Card language
 * @returns Twelve names, January first
 */
function shortMonths(language: string): string[] {
  return Localize.getTranslations(language).months.map((name) =>
    /^[^.]+\.$/.test(name) ? name.slice(0, -1) : name,
  );
}

/**
 * The card's short name of a month, cased as the word it takes the place of: a language that writes
 * its months small does so inside a phrase, and a heading that starts with one capitalizes it anyway.
 *
 * @param date - Any day of the month
 * @param language - Card language
 * @param written - The month as `Intl` wrote it there
 * @returns The name
 */
function shortMonth(date: Date, language: string, written: string): string {
  const name = shortMonths(language)[Zone.month(date)];
  const locale = monthFormat(language, 'short').resolvedOptions().locale;
  const first = written.charAt(0);
  return first !== first.toLocaleUpperCase(locale)
    ? name.charAt(0).toLocaleLowerCase(locale) + name.slice(1)
    : name;
}

/** The punctuation that closes a weekday in a date, as in "Thursday,". */
const WEEKDAY_END = /^\p{P}+/u;

/**
 * Name a day as the toolbar's heading does while the card shows that day alone (backlog item 772):
 * "**Thursday,** December 10", or in the short form "**Thu,** Dec 10", in the order the card's
 * language gives a date, and in full in its words. The short form takes the card's own name of the
 * month and no dot after the weekday either: "Do, 10. Dez". The weekday is the run set heavy, as the month is in a month's
 * heading, with the punctuation that closes it. The year stands in it only where it is not this
 * one, as in the range beside it (`rangeLabel`).
 *
 * @param date - The day
 * @param language - Card language
 * @param form - Its weekday and month in full or short, or short and never with its year
 * @param now - The current moment, whose year is left out
 * @returns The heading, in runs
 */
export function dayHeadingParts(
  date: Date,
  language: string,
  form: HeadingForm,
  now: Date,
): MonthHeadingText {
  if (form === 'bare') return dayHeadingParts(date, language, 'short', date);
  const withYear = Zone.year(date) !== Zone.year(now);
  const format = cachedFormat(`${language}|day-heading|${form}|${withYear}`, language, {
    weekday: form,
    month: form,
    day: 'numeric',
    ...(withYear && { year: 'numeric' }),
  });
  const runs: MonthHeadingPart[] = [];
  const push = (text: string, month: boolean) => {
    const last = runs[runs.length - 1];
    if (!text) return;
    if (last && last.month === month) last.text += text;
    else runs.push({ text, month });
  };
  const parts = format.formatToParts(utcCalendarDay(date));
  const short = form === 'short';
  parts.forEach(({ type, value }, index) => {
    const end = parts[index - 1]?.type === 'weekday' ? (WEEKDAY_END.exec(value)?.[0] ?? '') : '';
    push(short ? end.replace('.', '') : end, true);
    const rest = value.slice(end.length);
    if (short && type === 'month' && /\p{L}/u.test(rest)) {
      push(shortMonth(date, language, rest), false);
    } else push(short && type === 'weekday' ? rest.replace(/\.$/, '') : rest, type === 'weekday');
  });
  const first = runs[0];
  if (first) {
    const locale = format.resolvedOptions().locale;
    first.text = first.text.charAt(0).toLocaleUpperCase(locale) + first.text.slice(1);
  }
  return runs;
}

const dayHeadingSets = intlCache<string, ReadonlyArray<MonthHeadingText>>();

/**
 * A day's headings about as wide as any the card's language has, for the toolbar to measure
 * whether every day fits in full (`calendar-card-pro.ts` › `_syncMonthFit`), so paging from one day
 * to the next never moves between the two forms. Every weekday in the month with the longest name,
 * the longest weekday first, and then every month on that one, from which the widest there can be
 * adds up (`heading-fit.ts` › `probeWidth`).
 *
 * @param language - Card language
 * @param form - Their weekdays and months in full or short, or short without a year
 * @param now - The current moment
 * @param day - The day drawn: one of another year is written with it, and so are these
 * @returns The headings, in that form
 */
export function dayHeadings(
  language: string,
  form: HeadingForm,
  now: Date,
  day = now,
): ReadonlyArray<MonthHeadingText> {
  const year = Zone.year(now) + (Zone.year(day) === Zone.year(now) ? 0 : 1);
  const key = `${language}|${form}|${Zone.year(now)}|${year}|${form === 'long' ? '' : shortMonths(language).join()}`;
  let headings = dayHeadingSets.get(key);
  if (!headings) {
    const heading = (date: Date) => dayHeadingParts(date, language, form, now);
    const longest = (dates: Date[]) =>
      dates.reduce((best, date) =>
        monthHeadingText(heading(date)).length > monthHeadingText(heading(best)).length
          ? date
          : best,
      );
    const month = longest(Array.from({ length: 12 }, (_, index) => Zone.at(year, index, 20)));
    const week = Array.from({ length: 7 }, (_, index) =>
      Zone.at(year, Zone.month(month), 20 + index),
    );
    const weekday = longest(week);
    const months = Array.from({ length: 12 }, (_, index) => {
      const first = Zone.at(year, index, 20);
      const ahead = (Zone.day(weekday) - Zone.day(first) + 7) % 7;
      return Zone.at(year, index, 20 + ahead);
    });
    headings = [weekday, ...week.filter((date) => date !== weekday), ...months].map(heading);
    dayHeadingSets.set(key, headings);
  }
  return headings;
}

/** The letters that open a literal, which after a month written as a number are its unit: 月. */
const MONTH_UNIT = /^\p{L}+/u;

/** One run of a month heading's words: the month's own name, or what stands around it. */
export interface MonthHeadingPart {
  text: string;
  /** True for the month's name, which the toolbar sets bold; the year and the rest stay regular. */
  month: boolean;
}

/** A month heading as runs, in reading order, which joined give its words. */
export type MonthHeadingText = ReadonlyArray<MonthHeadingPart>;

/**
 * Name the month a page starts in, with its year, as the toolbar's heading, in runs that tell
 * the month's name from the rest: "November" and " 2026", or in the short form "Nov" and " 2026".
 *
 * The short form is the card's own name for the month (`shortMonths`) in the place the language gives
 * it beside its year, without a word that joins the two ("Dezembro de 2026", "Dez 2026"). A language whose short form counts the month instead ("12/2026") is asked for
 * its full one, and one that only ever counts it ("2026年12月") keeps what it writes.
 *
 * Always the month of the first day, never two: the week of Nov 30 – Dec 6 reads "November
 * 2026", as a desktop calendar's week view does. `Intl` writes it in the card's language, in the
 * form a language uses for a month standing on its own ("listopad 2026", not the genitive a
 * date takes). Home Assistant's `Intl` polyfill
 * writes the genitive instead, and the month is put back in its own form (`standaloneMonth`).
 * Where the label starts with the month it is capitalized in that language's own casing, as a
 * heading is; a label that starts with the year ("2026 m. lapkritis") is left as `Intl` writes
 * it, since its month is mid-phrase.
 *
 * Which run is the month comes from `Intl`'s own parts, never from where a word stands, since
 * the order is the language's: "2026년 11월" ends with it, and "2026年11月" holds it between two
 * literals. Where the month is a bare number, the letters written straight after it are its unit
 * and count as the month: Chinese writes 月 as a literal of its own, where Korean's 월 is already
 * part of the month, and "2026年11月" has its month in "11月" all the same. A space or punctuation
 * after the number ("11.2026 г.", "11/2026") is no unit and stays apart. The parts only mark
 * the boundaries. Their literals are not always `format`'s, which
 * writes a plain space where they write a no-break one in Russian, Ukrainian and Bulgarian, so
 * the words are `format`'s, cut at the parts' lengths, and read exactly as they always have. An
 * engine whose parts do not add up to its own text gets the words in one plain run.
 *
 * @param date - Any day of the month, usually the first day on screen
 * @param language - Card language
 * @param form - The month in full, short, or short without its year
 * @returns The heading, in runs
 */
export function monthHeadingParts(
  date: Date,
  language: string,
  form: HeadingForm = 'long',
): MonthHeadingText {
  if (form === 'bare') {
    const runs = monthHeadingParts(date, language, 'short');
    const [name, ...rest] = runs.filter((run) => run.month);
    if (!name) return runs;
    const { locale } = monthFormat(language, 'short').resolvedOptions();
    const text = name.text.charAt(0).toLocaleUpperCase(locale) + name.text.slice(1);
    return [{ ...name, text }, ...rest];
  }
  const named = form === 'short' && namesMonth(date, language, 'long');
  const format = monthFormat(language, named ? namedMonthForm(date, language) : form);
  const day = utcCalendarDay(date);
  let parts = format.formatToParts(day);
  let text = format.format(day);
  const at = parts.findIndex((part) => part.type === 'month');
  const written = parts[at]?.value ?? '';
  const month =
    at < 0
      ? written
      : named
        ? shortMonth(date, language, written)
        : standaloneMonth(written, day, language);
  const before = parts.slice(0, Math.max(at, 0)).reduce((n, part) => n + part.value.length, 0);
  if (month !== written && text.slice(before, before + written.length) === written) {
    text = text.slice(0, before) + month + text.slice(before + written.length);
    parts = parts.map((part, i) => (i === at ? { ...part, value: month } : part));
  }
  // The word that joins a month to the year after it goes too: "Dez de 2026" is "Dez 2026".
  const joint = parts[at + 1];
  if (named && parts[at + 2]?.type === 'year' && /\p{L}/u.test(joint.value)) {
    const start = before + month.length;
    text = `${text.slice(0, start)} ${text.slice(start + joint.value.length)}`;
    parts = parts.map((part, i) => (i === at + 1 ? { ...part, value: ' ' } : part));
  }
  if (parts[0]?.type === 'month') {
    const locale = format.resolvedOptions().locale;
    text = text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  }
  if (parts.reduce((length, part) => length + part.value.length, 0) !== text.length) {
    return [{ text, month: false }];
  }

  const runs: MonthHeadingPart[] = [];
  const push = (run: string, month: boolean) => {
    if (!run) return;
    const last = runs[runs.length - 1];
    if (last && last.month === month) last.text += run;
    else runs.push({ text: run, month });
  };
  let offset = 0;
  parts.forEach((part, i) => {
    let run = text.slice(offset, offset + part.value.length);
    offset += part.value.length;
    const previous = parts[i - 1];
    if (part.type === 'literal' && previous?.type === 'month' && /^\d+$/.test(previous.value)) {
      const unit = MONTH_UNIT.exec(run)?.[0] ?? '';
      push(unit, true);
      run = run.slice(unit.length);
    }
    push(run, part.type === 'month');
  });
  return runs;
}

/**
 * A month's name on its own, as a button names it: "March", or short "Mar".
 *
 * @param date - Any day of the month
 * @param language - Card language
 * @param form - In full or short
 * @returns The name, capitalized as a heading starting with it is
 */
export function monthName(date: Date, language: string, form: MonthForm = 'long'): string {
  const runs = monthHeadingParts(date, language, form === 'long' ? 'long' : 'bare');
  const months = runs.filter((run) => run.month);
  const text = (months.length > 0 ? months : runs).map((run) => run.text).join('');
  const { locale } = monthFormat(language, form).resolvedOptions();
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/**
 * The month a run of weeks is headed by, which are of no month themselves: that of the last day of the
 * week on top, so a month's 1st in that week names it.
 *
 * @param top - The first day of that week
 * @returns A day of the month
 */
export function weeksMonth(top: Date): Date {
  return addDays(startOfDay(top), 6);
}

/**
 * The month heading's words, as one string: `monthHeadingParts` joined.
 *
 * @param date - Any day of the month, usually the first day on screen
 * @param language - Card language
 * @param form - The month in full or short
 * @returns The heading
 */
export function monthHeading(date: Date, language: string, form: MonthForm = 'long'): string {
  return monthHeadingText(monthHeadingParts(date, language, form));
}

/** The month run of the toolbar heading, on its own for the picker's Month control. */
export function monthHeadingMonth(date: Date, language: string, form: MonthForm = 'long'): string {
  return (
    monthHeadingParts(date, language, form).find((part) => part.month)?.text ??
    cachedFormat(`${language}|month-alone|${form}`, language, { month: form }).format(
      utcCalendarDay(date),
    )
  );
}

/** The heading's year on its own for the picker's Year control. */
export function monthHeadingYear(date: Date, language: string): string {
  const day = utcCalendarDay(date);
  return (
    monthFormat(language, 'long')
      .formatToParts(day)
      .find((part) => part.type === 'year')?.value ??
    cachedFormat(`${language}|year-alone`, language, { year: 'numeric' }).format(day)
  );
}

/**
 * Join a month heading's runs into its words.
 *
 * @param heading - The heading, in runs
 * @returns Its words
 */
export function monthHeadingText(heading: MonthHeadingText): string {
  return heading.map((part) => part.text).join('');
}

/**
 * Whether a form of the month heading writes the month by name rather than as a bare number:
 * "Dec" or "12월", not the "12" of "2026-12".
 *
 * @param date - Any day of the month
 * @param language - Card language
 * @param form - The month in full or short
 * @returns True where the month's own part holds a letter
 */
function namesMonth(date: Date, language: string, form: MonthForm): boolean {
  const month = monthFormat(language, form)
    .formatToParts(utcCalendarDay(date))
    .find((part) => part.type === 'month');
  return month !== undefined && /\p{L}/u.test(month.value);
}

/**
 * The form whose order and spacing the short heading takes: the language's short one, or the full
 * one where the short counts the month, as Lithuanian's "2026-12" and Bulgarian's "12.2026 г." do.
 */
function namedMonthForm(date: Date, language: string): MonthForm {
  return namesMonth(date, language, 'short') || !namesMonth(date, language, 'long')
    ? 'short'
    : 'long';
}

/** The picker's month choice, by the card's short name for the month. */
export function monthChoiceLabel(date: Date, language: string): string {
  return monthHeadingMonth(date, language, 'short');
}

/**
 * The words a list writes at the start of a month rule: the month the rule opens, with its year,
 * abbreviated as the toolbar's heading is in its short form ("Dec 2026", "Dez 2026").
 *
 * @param date - Any day of the month the rule opens
 * @param language - Card language
 * @returns The label
 */
export function monthRuleLabel(date: Date, language: string): string {
  return monthHeading(date, language, 'short');
}

const monthHeadingSets = intlCache<string, ReadonlyArray<MonthHeadingText>>();

/**
 * Every month's heading in one year, in one form and language, so the toolbar can keep the room
 * of the widest and paging never moves the controls beside it.
 *
 * The browser picks the widest, from the twelve laid over one another in the card's own font,
 * so no character count stands in for a width. The year is fixed: the heading's figures are
 * tabular, so every four-digit year is as wide as any other.
 *
 * @param language - Card language
 * @param form - The month in full or short
 * @returns Twelve headings, in runs, January first
 */
export function monthHeadings(
  language: string,
  form: HeadingForm = 'long',
): ReadonlyArray<MonthHeadingText> {
  // The card's own names arrive with its language's file, which may be after a first draw.
  const key = `${language}|${form}|${form === 'long' ? '' : shortMonths(language).join()}`;
  let headings = monthHeadingSets.get(key);
  if (!headings) {
    headings = Array.from({ length: 12 }, (_, month) =>
      monthHeadingParts(Zone.at(2000, month, 1), language, form),
    );
    monthHeadingSets.set(key, headings);
  }
  return headings;
}

/**
 * Name a day in the card's language by its weekday and date, without its year: "Tue, Dec 8".
 * For a list that names each day's month and year above it, as the search panel's does.
 *
 * @param date - The day
 * @param language - Card language
 * @returns The day's name
 */
export function dayName(date: Date, language: string): string {
  return dateFormat(language, false, true).format(utcCalendarDay(date));
}

/**
 * Name a day in full, for assistive technology: "Tuesday, December 8", with its year in another one.
 *
 * @param date - The day
 * @param language - Card language
 * @returns The day's name
 */
export const longDayName = (date: Date, language: string): string =>
  monthHeadingText(dayHeadingParts(date, language, 'long', new Date()));

const nearDayWords = intlCache<string, string>();

/**
 * The language's own word for today or tomorrow, capitalized, from `Intl.RelativeTimeFormat`,
 * which knows both in every card language; a browser without data for one answers in English, or
 * for Nynorsk in Bokmål ({@link intlLocales}).
 *
 * @param language - Card language
 * @param days - 0 for today, 1 for tomorrow
 * @returns "Today", "Heute", "Aujourd’hui", …
 */
function nearDayWord(language: string, days: 0 | 1): string {
  const key = `${language}|${days}`;
  let word = nearDayWords.get(key);
  if (word === undefined) {
    const format = new Intl.RelativeTimeFormat(intlLocales(language), { numeric: 'auto' });
    const raw = format.format(days, 'day');
    word = raw.charAt(0).toLocaleUpperCase(format.resolvedOptions().locale) + raw.slice(1);
    nearDayWords.set(key, word);
  }
  return word;
}

/** The language's own word for "today", capitalized ({@link nearDayWord}). */
export function todayWord(language: string): string {
  return nearDayWord(language, 0);
}

/**
 * A day, with a time where it has one, as the popover's closed date rows say it, an event's and a
 * to-do's alike (backlog item 932): "Today", "Tomorrow, 13:00", "Sat, Dec 26, 13:00", and the year
 * as well where it is another one. The to-dos reach it through their kit (`TodoKit.dayTime`).
 *
 * @param day - The day, as any moment of it
 * @param time - Its time, already written (`formatTime`), or empty for the day alone
 * @param language - Card language
 * @param now - The current moment, which today and tomorrow are read from
 * @param separator - What the card joins a day and a time with, its own string
 * @returns The words
 */
export function dayTime(
  day: Date,
  time: string,
  language: string,
  now: Date,
  separator: string,
): string {
  const days = getCalendarDayDiff(now, day);
  const date =
    days === 0 || days === 1
      ? nearDayWord(language, days)
      : dateFormat(language, Zone.year(day) !== Zone.year(now), true).format(utcCalendarDay(day));
  return time ? `${date}${separator}${time}` : date;
}

/**
 * What the home button is called: "Today" while home holds today, which is every card whose
 * window covers today, and otherwise the day home's list starts from ({@link leadingDay}), so
 * the name says where the button goes. Its tooltip and its accessible name; the button itself
 * is an icon.
 *
 * @param home - The page the card opens with
 * @param language - Card language
 * @param now - The current moment
 * @param latestFirst - Whether the list starts from the most recent day
 * @returns The button's name
 */
export function homeButtonName(
  home: PageRange,
  language: string,
  now: Date,
  latestFirst = false,
): string {
  if (rangeContains(home, now)) return todayWord(language);
  return rangeLabel({ start: leadingDay(home, latestFirst), days: 1 }, language, now);
}

/**
 * What a month's home button is called: "Today" while home's heading names today's month, and
 * otherwise that month, as the heading writes it in full ("January 2027"), so the name says where
 * the button goes. Today drawn among another month's first or last days does not count, as it does
 * for the other views (`homeButtonName`), since the button goes to the month the heading names.
 *
 * @param home - The month page the card opens with, its six weeks
 * @param language - Card language
 * @param now - The current moment
 * @returns The button's name
 */
export function monthHomeButtonName(home: PageRange, language: string, now: Date): string {
  const month = majorityMonth(home);
  return Zone.year(month) === Zone.year(now) && Zone.month(month) === Zone.month(now)
    ? todayWord(language)
    : monthHeading(month, language);
}
