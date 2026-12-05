/**
 * The vertical rules between days, as Columns and Grid both decide them: which boundary each
 * day opens, and which rule, if any, its gutter carries. Each view draws the rule itself, since
 * the rows a rule spans belong beside that view's own grid template.
 */

import * as Leaves from './leaves';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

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
