/**
 * The vertical rules between days, as Columns and Grid both decide them: which boundary each
 * day opens, and which rule, if any, its gutter carries. Each view draws the rule itself, since
 * the rows a rule spans belong beside that view's own grid template. And the dates every mode of
 * Agenda names a week by.
 */

import * as Leaves from './leaves';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { addDays } from '../utils/dates';
import * as FormatUtils from '../utils/format';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

/**
 * Where each day sits relative to the one before it.
 */
export interface DayBoundary {
  isNewWeek: boolean;

  isNewMonth: boolean;
}

/** A rule in the gutter to the inline-start of a day. */
export interface DaySeparator {
  kind: 'day' | 'week' | 'month';
  width: string;
  color: string;
  /** The pill's number color, for a week separator that takes the pill's background. */
  ink?: string;
}

/**
 * Classify every day in a run by the boundaries it opens.
 *
 * Week boundaries compare week numbers, not weekday indices, so missing days under
 * `show_empty_days: false` do not hide the boundary.
 *
 * @param days - Days to classify, already grouped and in ascending date order
 * @returns One entry per day, index-aligned with the input
 */
export function computeDayBoundaries(days: Types.EventsByDay[]): DayBoundary[] {
  return days.map((day, index) => {
    const prevDay = index > 0 ? days[index - 1] : undefined;

    return {
      isNewWeek: !prevDay || day.weekNumber !== prevDay.weekNumber,
      isNewMonth: Boolean(prevDay && day.monthNumber !== prevDay.monthNumber),
    };
  });
}

/**
 * Decide which rule, if any, belongs in the gutter to the inline-start of a day.
 *
 * Precedence is month, then week, then day, matching list view. Each family is gated on its
 * own width, so a disabled month or week rule falls through to the next visible boundary
 * rather than leaving a blank gap; week-number pills live inside the days, while rules live
 * between them, so there is no list-view-style collision to suppress.
 *
 * @param boundary - What this day opens relative to the one before it
 * @param config - Card configuration, already resolved for the view
 * @param lanes - Whether the view draws a row per lane, which rules its days where the card
 *   does not ({@link ViewConfig.daySeparatorRule}); Grid draws none
 * @returns The rule to draw, or null when this gutter carries none
 */
export function resolveSeparator(
  boundary: DayBoundary,
  config: Types.Config,
  lanes = false,
): DaySeparator | null {
  if (boundary.isNewMonth && !ViewConfig.isZeroLength(config.month_separator_width)) {
    return {
      kind: 'month',
      width: config.month_separator_width,
      color: config.month_separator_color,
    };
  }

  if (boundary.isNewWeek && !ViewConfig.isZeroLength(config.week_separator_width)) {
    return {
      kind: 'week',
      width: config.week_separator_width,
      color: Leaves.weekSeparatorColor(config),
      ink: Leaves.weekSeparatorInk(config),
    };
  }

  const day = ViewConfig.daySeparatorRule(config, lanes);
  return day ? { kind: 'day', ...day } : null;
}

/**
 * The week a day is in, as its number counts it: a week whose numbers begin anew on January 1 ends the
 * day before.
 *
 * @param day - The day
 * @param config - Card configuration
 * @param hass - Home Assistant instance, whose locale says when a week begins
 * @returns Its first day, and how many it has
 */
export function weekOf(
  { timestamp }: Types.EventsByDay,
  config: Types.Config,
  hass?: Types.Hass | null,
): Paging.PageRange {
  const day = new Date(timestamp);
  const [year, month, date] = [Zone.year(day), Zone.month(day), Zone.date(day)];
  const into =
    (Zone.day(day) - FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass?.locale) + 7) % 7;
  const at = (days: number) => Zone.at(year, month, date - into + days);
  const inYear = [0, 1, 2, 3, 4, 5, 6].map(at).filter((each) => Zone.year(each) === year);
  return config.show_week_numbers === 'simple'
    ? { start: inYear[0], days: inYear.length }
    : { start: at(0), days: 7 };
}

/**
 * A week's dates, "Jan 4 – 10". The week a new year begins in says it, "Dec 28 – Jan 3, 2027", or the
 * first one drawn after that.
 *
 * @param day - The week's first day drawn
 * @param before - The day drawn before it, or undefined where the card begins, which is held to today
 * @param config - Card configuration
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @param yearSaid - Whether the month's name beside them says the year already
 * @returns The dates
 */
export function weekDates(
  day: Types.EventsByDay,
  before: Types.EventsByDay | undefined,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  yearSaid = false,
): string {
  const endYear = ({ start, days }: Paging.PageRange) => Zone.year(addDays(start, days - 1));
  const week = weekOf(day, config, hass);
  const year = endYear(week);
  const known = before ? endYear(weekOf(before, config, hass)) : Zone.year(new Date());
  // A label names the year unless the moment it is read at gives it away.
  const readAt = Zone.at(yearSaid || year === known ? year : year - 2, 0, 1);
  return Paging.rangeLabel(week, language, readAt);
}
