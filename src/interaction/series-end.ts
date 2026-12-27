/**
 * How a series that ends is sent to Home Assistant's Local Calendar when it is changed from one of
 * its dates on (backlog item 1006), so that it keeps its dates with every version of the library it
 * is kept by, `ical`.
 *
 * Up to 14.4 that takes the dates before the change off the `COUNT` it is sent, those of the new
 * rule before the new start. From 14.5 on it takes the rule as it is sent, and works out how many
 * are left only where it is sent none. The card can't see which one it writes to. So it sends
 *
 * - no rule where neither the rule nor the start changes and it has a `COUNT`: both then take the
 *   dates before it off the count they hold;
 * - the last day as an `UNTIL` where either changes, which both take as it is.
 *
 * An `UNTIL` is always sent: up to 14.4 one kept in a time zone can't be left out. It is written as
 * the whole of its day on Home Assistant's clock, so neither another start, a clock change nor a
 * browser in another zone lets its last date go or another in.
 */

import * as Times from './event-times';
import { type Draft, type SeriesRow, partsWindow } from './popover-model';
import * as RRule from './rrule';
import { intlLocales } from '../translations/intl-locales';

/** What the calendar said of the series, read over `partsWindow`. */
export interface SeriesRead {
  readonly rows: readonly SeriesRow[];
  /** The date the change is made from, one of `rows`. */
  readonly row: SeriesRow;
  /** Home Assistant's time zone, which Local Calendar keeps its events in. */
  readonly timeZone?: string;
}

const DAY = 86400000;

/** How far a rule is followed: longer than any that Home Assistant can hold. */
const FOLLOWED = 400000;

/** The day a date falls on, written `YYYY-MM-DD…` or `YYYYMMDD…`, counted from January 1, 1970. */
function dayOf(text: string): number {
  const date = text.replace(/-/g, '');
  return Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8)) / DAY;
}

/** The day it is somewhere, or undefined for a zone the browser doesn't know. */
function dayIn(timeZone: string, at: Date): number | undefined {
  try {
    const format = new Intl.DateTimeFormat(intlLocales('en'), {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const parts = format.formatToParts(at);
    const [year, month, day] = ['year', 'month', 'day'].map((type) =>
      Number(parts.find((part) => part.type === type)?.value),
    );
    return Date.UTC(year, month - 1, day) / DAY;
  } catch {
    return undefined;
  }
}

const countOf = (rule: string): number => Number(/(?:^|;)COUNT=(\d+)/i.exec(rule)?.[1] ?? 0);

/** The next day a rule repeats on, from `day` on or back. */
function nextDay(
  rule: RRule.RepeatRule,
  from: number,
  day: number,
  step: 1 | -1 = 1,
): number | undefined {
  for (let left = FOLLOWED; left; left--, day += step) {
    if (RRule.repeatsOn(rule, from, day)) return day;
  }
  return undefined;
}

/** How many days a rule repeats on from one day up to another, that one left out. */
function daysBetween(rule: RRule.RepeatRule, from: number, to: number): number {
  let count = 0;
  for (let day = from; day < to; day++) if (RRule.repeatsOn(rule, from, day)) count++;
  return count;
}

/**
 * How many dates a series ending after a count has before one of them, and from it on, those deleted
 * or changed alone included: told by its first and its last, or by one of them where the other is too
 * far off to be read. With its first or its last deleted the two are fewer than the count. A date
 * changed alone in a part before this one may be among those read, and isn't one of its own.
 *
 * @param rule - The series' rule
 * @param here - The date
 * @param days - The days its dates that were read stand on in it
 * @param original - The draft the popover opened with, which they were read around
 * @returns Both, or undefined where neither end was read
 */
function datesAround(
  rule: RRule.RepeatRule,
  here: number,
  days: readonly number[],
  original: Draft,
): { before: number; left: number } | undefined {
  const count = rule.end.kind === 'after' ? rule.end.count : 0;
  const window = partsWindow(original);
  const [first, last] = [Math.min(...days), Math.max(...days)];
  const [previous, next] = [nextDay(rule, here, first - 1, -1), nextDay(rule, here, last + 1)];
  const before =
    !previous || previous > window.start.getTime() / DAY + 1
      ? daysBetween(rule, first, here)
      : undefined;
  const left =
    !next || next < window.end.getTime() / DAY - 1 ? daysBetween(rule, here, last + 1) : undefined;
  if (left === undefined)
    return before === undefined ? undefined : { before, left: count - before };
  return { before: Math.min(before ?? count, count - left), left };
}

/**
 * The rule to send for a change of this and all future events of a series Local Calendar keeps.
 *
 * A count that is changed still counts the whole series, as the number it replaces did: one more is
 * one date more. A count the series didn't have counts from the event changed.
 *
 * @param sent - The rule as the draft writes it
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @param now - The draft it would open with now
 * @param read - What the calendar said of the series
 * @returns The rule, or undefined to leave it out, which keeps the one the series has
 */
export function futureRule(
  sent: string | undefined,
  draft: Draft,
  original: Draft,
  now: Draft,
  { rows, row, timeZone }: SeriesRead,
): string | undefined {
  const stored = row.rrule;
  if (!sent || !stored) return sent;
  const { start, allDay } = draft.times;
  const [asked, held] = [countOf(sent), countOf(stored)];
  const ends = /(?:^|;)UNTIL=/i.test(sent);
  if (!asked && !ends) return sent;
  if (
    sent === stored &&
    allDay === now.times.allDay &&
    start.getTime() === now.times.start.getTime()
  ) {
    return asked ? undefined : sent;
  }

  const here = dayOf(row.start.dateTime ?? row.start.date ?? '');
  const shown = dayOf(Times.dateValue(start));
  const day = allDay ? shown : timeZone && dayIn(timeZone, start);
  if (typeof day !== 'number') return sent;
  const plain = sent.replace(/(^|;)(?:COUNT|UNTIL)=[^;]*/gi, '').replace(/^;/, '');
  const next = RRule.parseRRule(plain);
  const before = RRule.parseRRule(stored);
  let last: number | undefined;

  if (asked) {
    const days = rows
      .filter(({ uid, rrule }) => uid === row.uid && (!rrule || rrule === stored))
      .map((each) => (each.rrule ? (each.start.dateTime ?? each.start.date) : each.recurrence_id))
      .map((text) => dayOf(text ?? ''))
      .filter((each) => !Number.isNaN(each));
    if (next.kind !== 'rule') {
      // A rule the popover can't show is never changed, only its start: it ends as many days later.
      // With a date missing, its last one may be another.
      if (new Set(days).size !== held) return sent;
      last = Math.max(...days) + day - here;
    } else {
      let left: number | undefined = asked;
      if (before.kind === 'rule' && held && before.rule.freq === next.rule.freq) {
        const around = datesAround(before.rule, here, days, original);
        // From its first date on, a count is taken as it is sent.
        if (!around || around.left === held) return sent;
        left = around.left;
        if (asked !== held) {
          // One is missing at either end, and only the first would be before it.
          if (around.before + left !== held) return sent;
          left += asked - held;
        }
      } else if (before.kind === 'rule' && !days.some((each) => each < here)) {
        // No date before it, where one would have been read.
        const previous = nextDay(before.rule, here, here - 1, -1);
        if (previous && previous > partsWindow(original).start.getTime() / DAY + 1) return sent;
      }
      last = nextDay(next.rule, day, day);
      while (last !== undefined && --left > 0) last = nextDay(next.rule, day, last + 1);
    }
  } else {
    const endOf = ({ repeat }: Pick<Draft, 'repeat'>) =>
      repeat.kind === 'rule' && repeat.rule.end.kind === 'on' ? repeat.rule.end.until : undefined;
    const until = /(?:^|;)(UNTIL=\w+)/i.exec(stored)?.[1];
    const chosen = endOf(draft);
    if (until && chosen === endOf(original)) {
      // As the series has it: on Home Assistant's clock, or in UTC and read on this one.
      const repeat = RRule.parseRRule(`FREQ=DAILY;${until}`, row.start.dateTime);
      const utc = /Z$/i.test(until) ? here - dayOf(Times.dateValue(now.times.start)) : 0;
      last = dayOf(endOf({ repeat }) ?? '') + utc;
    } else if (chosen) {
      last = dayOf(chosen) + day - shown;
    }
  }
  if (last === undefined || Number.isNaN(last)) return sent;
  // Never before the event itself, which would then be gone.
  const until = new Date(Math.max(last, day) * DAY).toISOString().slice(0, 10).replace(/-/g, '');
  return `${plain};UNTIL=${until}${allDay ? '' : 'T235959'}`;
}
