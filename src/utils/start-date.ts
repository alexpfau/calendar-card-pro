/**
 * Start date expression parser for Calendar Card Pro
 * Parses the relative-date grammar accepted by the `start_date` config option, and resolves
 * the window a `start_date` opens (`getTimeWindow`).
 *
 * Kept free of the card's heavier modules, so `config/view.ts`, which the editor bundles too,
 * can resolve a window without carrying the translation tables `utils/format.ts` imports.
 */

import { addDays, getLocalDateKey, startOfDay } from './dates';
import * as Logger from './logger';
import * as Zone from './zone';

const MAX_OPERATORS = 8;

/** Result of parsing a `start_date` expression. */
export type ParseResult =
  { kind: 'ok'; date: Date } | { kind: 'error'; message: string } | { kind: 'nomatch' };

const WEEKDAYS: Readonly<Record<string, number>> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const ANCHOR_TODAY = 'today';
const ANCHOR_START_OF_WEEK = 'start_of_week';
const ANCHOR_URL = 'url';

/** What the editor's From the Page URL writes: the anchor itself. */
export const URL_ANCHOR = ANCHOR_URL;

/** The page URL's query parameter a `url` start date reads: `?date=2026-12-22`. */
export const URL_DATE_PARAM = 'date';

/** The one form `?date=` takes, as `{date}` in a day action writes it. */
const URL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** What the editor's Tomorrow writes; `+1` reads as Tomorrow too (`startDateShortcut`). */
export const TOMORROW = 'today+1';

/** What the editor's Start of Week writes: the anchor itself. */
export const START_OF_WEEK = ANCHOR_START_OF_WEEK;

/**
 * The shortcut a start date reads as: `today+1` and `+1` as Tomorrow, `start_of_week` as Start of
 * Week. Spaces and capitals do not count, as they do not where the date is resolved
 * (`parseStartDateExpression`), so `today + 1` and `Today+1` are Tomorrow too: a value that
 * resolves to the same day as a shortcut written another way opens the same month.
 *
 * The editor offers its choices by it, and Month opens today's month for exactly these
 * (`ViewConfig.monthOpensToday`), so the two read every value alike.
 *
 * @param value - The configured `start_date`
 * @returns The shortcut, or undefined for any other value
 */
export function startDateShortcut(value: string): 'tomorrow' | 'start_of_week' | undefined {
  const text = value.replace(/\s+/g, '').toLowerCase();
  if (text === TOMORROW || text === '+1') return 'tomorrow';
  if (text === START_OF_WEEK) return 'start_of_week';
  return undefined;
}

function forwardToWeekday(date: Date, weekday: number): Date {
  const delta = (weekday - Zone.day(date) + 7) % 7;
  return addDays(date, delta);
}

function backwardToWeekday(date: Date, weekday: number): Date {
  const delta = (Zone.day(date) - weekday + 7) % 7;
  return addDays(date, -delta);
}

function startOfWeek(date: Date, firstDayOfWeek: number): Date {
  return backwardToWeekday(date, ((firstDayOfWeek % 7) + 7) % 7);
}

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';

  for (const char of input) {
    if (char === '+' || char === '-') {
      tokens.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  tokens.push(current);

  return tokens;
}

/**
 * Whether an expression resolves differently for different first weekdays.
 *
 * Exactly one thing in this grammar consults `firstDayOfWeek`: the `start_of_week`
 * anchor. Every weekday anchor lands on the next `monday`, `sat`, … from today, and every
 * operator adds days, weeks or a weekday offset — none of which move when the week starts
 * somewhere else.
 *
 * This lives here, beside the grammar it describes, because the event cache key needs the
 * same answer and re-implementing it drifted in both directions at once. The copy was a
 * regex over the raw config value, and it matched `end_of_week` — never an anchor here —
 * while failing on any value carrying whitespace, because `getTimeWindow` trims before
 * parsing and the regex did not. That second half was the live defect: a padded
 * `" start_of_week"` resolved to a week-relative window but was keyed as though it were
 * absolute, so a Sunday-start and a Monday-start profile shared one cache entry while
 * asking Home Assistant for different days.
 *
 * Reusing `tokenize` and the normalization step rather than restating them is the point —
 * a future anchor or operator that reads `firstDayOfWeek` has to be added a few lines
 * below, where this predicate is visible, and `tests/start-date-week-relative.test.ts`
 * reconciles the two by measuring whether the resolved date actually moves.
 *
 * @param input - Raw `start_date` config value, trimmed or not
 * @returns `true` when the resolved date depends on the first day of the week
 */
export function isWeekRelative(input: string): boolean {
  const normalized = String(input).replace(/\s+/g, '').toLowerCase();
  if (normalized === '') return false;

  return tokenize(normalized)[0] === ANCHOR_START_OF_WEEK;
}

/**
 * Whether a start date reads the page URL: its anchor is `url` (`start_date: url`, `url+1`,
 * `url-mon`). Spaces and capitals do not count, as they do not where the date is resolved.
 *
 * @param input - Raw `start_date` config value, of any type
 * @returns `true` when the card resolves it against the page URL (`resolveUrlStartDate`)
 */
export function isUrlAnchored(input: unknown): boolean {
  if (typeof input !== 'string') return false;
  const normalized = input.replace(/\s+/g, '').toLowerCase();
  return normalized !== '' && tokenize(normalized)[0] === ANCHOR_URL;
}

/**
 * A `url` start date as it stands for one page URL: with a date in `?date=`, that date with the
 * expression's operators applied, as a fixed `YYYY-MM-DD`; without one, the expression as written,
 * whose `url` anchor reads as today (`parseStartDateExpression`), so it moves on at midnight as
 * `today` does. A date that is not `YYYY-MM-DD`, or names no real day (`2026-02-30`), is reported
 * back as `invalid` and read as no date.
 *
 * Every reader of `start_date` then sees an ordinary value: the window, the cache key, the
 * month Month opens and the midnight roll need nothing of their own for it.
 *
 * @param value - A `start_date` whose anchor is `url` (`isUrlAnchored`)
 * @param search - The page URL's query string, `?date=2026-12-22` or empty
 * @returns The start date to use, and the unreadable `?date=` value where there was one
 */
export function resolveUrlStartDate(
  value: string,
  search: string,
): { startDate: string; invalid?: string } {
  const raw = new URLSearchParams(search).get(URL_DATE_PARAM);
  if (raw === null || raw === '') return { startDate: value };

  const match = URL_DATE_PATTERN.exec(raw);
  const [year, month, day] = match ? match.slice(1).map(Number) : [0, 0, 0];
  // Noon, so a day that starts at 01:00, where a clock change skips midnight, is still this day.
  // Reading the fields back tells a real day from one `Date` moved: a day its month lacks rolls
  // into the next, a year below 100 reads as 19xx, and a day a zone skipped whole, as Pacific/Apia
  // skipped December 30, 2011, lands on the next.
  const date = Zone.at(year, month - 1, day, 12);
  if (
    !match ||
    Zone.year(date) !== year ||
    Zone.month(date) !== month - 1 ||
    Zone.date(date) !== day
  ) {
    return { startDate: value, invalid: raw };
  }

  const parsed = parseStartDateExpression(value, 1, date);
  // A malformed expression is left as written, for `getTimeWindow` to report.
  if (parsed.kind !== 'ok' || isNaN(parsed.date.getTime())) return { startDate: value };
  return { startDate: getLocalDateKey(parsed.date) };
}

/**
 * The day a start date stands for, as `YYYY-MM-DD`, without logging: a fixed date as written, and
 * an expression resolved against `now`. One the window would not read falls back to today, as
 * `getTimeWindow` does.
 *
 * @param value - A start date, fixed or relative
 * @param now - The moment a relative one is resolved against
 * @returns The day
 */
export function startDayKey(value: string, now: Date = new Date()): string {
  const fixed = URL_DATE_PATTERN.exec(value.trim());
  if (fixed) return value.trim();
  const parsed = parseStartDateExpression(value, 1, now);
  return getLocalDateKey(
    parsed.kind === 'ok' && !isNaN(parsed.date.getTime()) ? parsed.date : startOfDay(now),
  );
}

/**
 * Parse a start date expression such as `start_of_week+7`, `today+sat` or `monday-1w`. `url`
 * anchors on `now`'s day, which is today unless the caller hands in the page URL's day
 * (`resolveUrlStartDate`).
 *
 * @param input - Raw `start_date` config value
 * @param firstDayOfWeek - Resolved first day of week (0 = Sunday, 1 = Monday)
 * @param now - Reference date the expression is evaluated against
 * @returns Parsed date, a description of what is malformed, or `nomatch` when
 *   the value is not an expression in this grammar at all
 */
export function parseStartDateExpression(
  input: string,
  firstDayOfWeek: number,
  now: Date,
): ParseResult {
  const normalized = String(input).replace(/\s+/g, '').toLowerCase();
  if (normalized === '') return { kind: 'nomatch' };

  const tokens = tokenize(normalized);
  const anchor = tokens[0];
  const operators = tokens.slice(1);

  let cursor: Date;
  if (anchor === ANCHOR_TODAY) {
    cursor = startOfDay(now);
  } else if (anchor === ANCHOR_START_OF_WEEK) {
    cursor = startOfWeek(now, firstDayOfWeek);
  } else if (anchor in WEEKDAYS) {
    cursor = forwardToWeekday(startOfDay(now), WEEKDAYS[anchor]);
  } else if (anchor === '' || anchor === ANCHOR_URL) {
    // `url` with no date from the page reads as today (`resolveUrlStartDate`).
    cursor = startOfDay(now);
  } else {
    return { kind: 'nomatch' };
  }

  if (operators.length > MAX_OPERATORS) {
    return {
      kind: 'error',
      message: `too many operators (maximum ${MAX_OPERATORS})`,
    };
  }

  for (const operator of operators) {
    const sign = operator[0] === '-' ? -1 : 1;
    const operand = operator.slice(1);

    if (operand === '') {
      return { kind: 'error', message: `dangling "${operator[0]}" with no value` };
    }

    if (operand in WEEKDAYS) {
      const weekday = WEEKDAYS[operand];
      cursor = sign > 0 ? forwardToWeekday(cursor, weekday) : backwardToWeekday(cursor, weekday);
      continue;
    }

    const weeksMatch = operand.match(/^(\d+)w$/);
    if (weeksMatch) {
      cursor = addDays(cursor, sign * parseInt(weeksMatch[1], 10) * 7);
      continue;
    }

    const daysMatch = operand.match(/^(\d+)$/);
    if (daysMatch) {
      cursor = addDays(cursor, sign * parseInt(daysMatch[1], 10));
      continue;
    }

    return { kind: 'error', message: `unrecognized operand "${operand}"` };
  }

  return { kind: 'ok', date: cursor };
}

/**
 * Calculate time window for event fetching
 *
 * Half-open, like the window `processRawEvents` keeps: from local midnight on the first day
 * to local midnight after the last, which Home Assistant's calendar API treats as an
 * exclusive end. The end used to be the close of the day after the last one, so every card
 * asked for one day more than it could draw.
 *
 * @param daysToShow - Number of days to show in the calendar
 * @param startDate - Optional start date: a relative expression (`today+7`,
 *   `start_of_week`, `monday+1w`, …), an ISO string, or `YYYY-MM-DD`. A `url` anchor reads as
 *   today here; the card resolves it against the page URL first (`resolveUrlStartDate`)
 * @param firstDayOfWeek - Resolved first day of week (0 = Sunday, 1 = Monday),
 *   required by week-relative expressions such as `start_of_week`
 * @param now - The moment a relative start date is resolved against
 * @returns Object containing start and end dates for the calendar window
 */
export function getTimeWindow(
  daysToShow: number,
  startDate: string | undefined,
  firstDayOfWeek: number,
  now: Date = new Date(),
): { start: Date; end: Date } {
  let start: Date;

  const today = (): Date => Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));

  const rawStartDate = startDate === undefined || startDate === null ? '' : String(startDate);

  if (rawStartDate.trim() !== '') {
    try {
      const trimmed = rawStartDate.trim();

      const parsed = parseStartDateExpression(trimmed, firstDayOfWeek, now);

      if (parsed.kind === 'ok') {
        start = parsed.date;

        if (isNaN(start.getTime())) {
          Logger.warn(
            `start_date "${trimmed}" resolved outside the supported date range. Falling back to today.`,
          );
          start = today();
        } else {
          Logger.info(`Resolved start_date "${trimmed}" to ${getLocalDateKey(start)}`);
        }
      } else if (parsed.kind === 'error') {
        Logger.warn(`Invalid start_date "${trimmed}": ${parsed.message}. Falling back to today.`);
        start = today();
      } else if (trimmed.includes('T')) {
        start = Zone.parse(trimmed);

        if (isNaN(start.getTime())) {
          Logger.warn(`Invalid ISO date: ${trimmed}, falling back to today`);
          start = today();
        }
      } else {
        const [year, month, day] = trimmed.split('-').map(Number);

        if (year && month && day && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          start = Zone.at(year, month - 1, day);

          // `new Date(y, m - 1, d)` cannot fail on numbers this guard already bounded —
          // it rolls a day past the end of its month forward instead, so `2025-02-30`
          // becomes March 2 and an `isNaN` check here never fires. Reading the parts back
          // is the only way to tell a real date from one JavaScript quietly moved.
          if (
            Zone.year(start) !== year ||
            Zone.month(start) !== month - 1 ||
            Zone.date(start) !== day
          ) {
            Logger.warn(`Impossible date: ${trimmed}, falling back to today`);
            start = today();
          }
        } else {
          Logger.warn(`Malformed date: ${trimmed}, falling back to today`);
          start = today();
        }
      }
    } catch (error) {
      Logger.warn(`Error parsing date: ${rawStartDate}, falling back to today`, error);
      start = today();
    }
  } else {
    start = today();
  }

  Zone.setHours(start, 0, 0, 0, 0);

  const days = parseInt(daysToShow.toString()) || 3;
  return { start, end: addDays(start, days) };
}

/**
 * Whether a start date resolves against today, so the window it opens moves as days pass: no
 * start date, any relative expression, or a value so malformed that it falls back to today.
 *
 * Measured rather than parsed, by resolving the date a week apart, so it can never disagree
 * with `getTimeWindow` about which values are fixed dates. Every relative expression moves by
 * exactly that week and a fixed date does not move at all. The first weekday decides where a
 * week-relative date lands, never whether it moves, so any value answers here.
 *
 * @param startDate - The configured `start_date`
 * @param now - The moment it is resolved against
 * @returns True when the resolved first day depends on the current date
 */
export function startDateFollowsToday(
  startDate: string | undefined,
  now: Date = new Date(),
): boolean {
  const weekLater = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now) + 7, 12);
  return (
    getTimeWindow(1, startDate, 1, now).start.getTime() !==
    getTimeWindow(1, startDate, 1, weekLater).start.getTime()
  );
}
