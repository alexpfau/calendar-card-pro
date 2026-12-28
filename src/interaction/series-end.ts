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
 *   dates before it off the count they hold (but see `exceeds`);
 * - the last day as an `UNTIL` where either changes, which both take as it is.
 *
 * An `UNTIL` is always sent: up to 14.4 one kept in a time zone can't be left out.
 *
 * **Only what is certain is changed.** Everything else goes as the draft writes it. A count is
 * changed only where each of its dates was read as a row of its own: none deleted, none changed
 * alone or from a day on, none missing from the answer, and none in the two days before the one
 * changed. Nor is one made of whole days or of times now, one kept from UTC+12 on, a series in
 * another time zone than Home Assistant's, a rule with more than one time a day, one the popover
 * can't show, or an end or a count chosen anew. A wrong guess here deletes dates, or brings deleted
 * ones back.
 */

import * as Times from './event-times';
import type { Draft, SeriesRow } from './popover-model';
import * as RRule from './rrule';
import { intlLocales } from '../translations/intl-locales';
import * as Zone from '../utils/zone';

/** What the calendar said of the series, read over `partsWindow`. */
export interface SeriesRead {
  readonly rows: readonly SeriesRow[];
  /** The date the change is made from, one of `rows`. */
  readonly row: SeriesRow;
  /** Home Assistant's time zone, which Local Calendar keeps its events in. */
  readonly timeZone: string;
}

/** A time on Home Assistant's clock, which is all Local Calendar goes by. */
interface Wall {
  /** Its day, counted from January 1, 1970. */
  day: number;
  /** `HHMMSS`, or empty for a whole day. */
  clock: string;
}

const DAY = 86400000;

/** How many days a rule is followed at most: some hundred years. */
const FOLLOWED = 40000;

/** The parts of a rule that say on which days it repeats, and none a time of day. */
const DAYS_ALONE =
  /^(?:(?:FREQ=(?:DAI|WEEK|MONTH|YEAR)LY|(?:INTERVAL|COUNT|UNTIL|WKST|BYDAY|BYMONTHDAY|BYMONTH|BYSETPOS)=[^;=]+)(?:;|$))+$/i;

/** A date or a time as Home Assistant or a rule writes it, on Home Assistant's clock already. */
function written(text: string | null | undefined): Wall | undefined {
  const parts = /^(\d{4})-?(\d\d)-?(\d\d)(?:T(\d\d):?(\d\d):?(\d\d))?/.exec(text ?? '');
  if (!parts) return undefined;
  const [, year, month, date, ...clock] = parts;
  return { day: Date.UTC(+year, +month - 1, +date) / DAY, clock: clock.join('') };
}

/** A moment on Home Assistant's clock, or undefined for a zone the browser doesn't know. */
function wallIn(timeZone: string, at: Date): Wall | undefined {
  try {
    const parts = new Intl.DateTimeFormat(intlLocales('en'), {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(at);
    const part = (type: string) => parts.find((each) => each.type === type)?.value ?? '';
    return {
      day: Date.UTC(+part('year'), +part('month') - 1, +part('day')) / DAY,
      clock: ['hour', 'minute', 'second'].map((type) => part(type).padStart(2, '0')).join(''),
    };
  } catch {
    return undefined;
  }
}

/** The last day an end covers of an event at a time of day. */
const covered = (end: Wall, clock: string): number =>
  end.clock && clock > end.clock ? end.day - 1 : end.day;

const secondsOf = (clock: string): number =>
  +clock.slice(0, 2) * 3600 + +clock.slice(2, 4) * 60 + +clock.slice(4);

const partOf = (rule: string, name: string): string =>
  new RegExp(`(?:^|;)${name}=([^;]*)`, 'i').exec(rule)?.[1] ?? '';

/** How a draft repeats, whatever that ends on. */
const repeatOf = ({ repeat }: Draft): string =>
  JSON.stringify(repeat.kind === 'rule' ? { ...repeat.rule, end: 0 } : repeat);

const endOf = ({ repeat }: Draft): string =>
  JSON.stringify(repeat.kind === 'rule' ? repeat.rule.end : 0);

/** How many days a rule repeats on from one day up to another, that one left out. */
function daysBetween(rule: RRule.RepeatRule, from: number, to: number): number {
  let count = 0;
  for (let day = from; day < to; day++) if (RRule.repeatsOn(rule, from, day)) count++;
  return count;
}

/** The day of a rule's nth date from one it repeats on, or undefined where that is too far off. */
function nthDay(rule: RRule.RepeatRule, from: number, nth: number): number | undefined {
  for (let day = from; day < from + FOLLOWED; day++) {
    if (RRule.repeatsOn(rule, from, day) && --nth < 1) return day;
  }
  return undefined;
}

/**
 * The last day to send for a series that ends on a day, where the rule as the draft writes it would
 * cover another.
 *
 * That is written at the new start's time of day, as it is here. So the first part of a series split
 * by `ical` from 14.5 on, which ends a second before the next one's first event, takes that day
 * along; and with Home Assistant in another zone the last date may fall out.
 *
 * @param sent - The end the draft writes
 * @param stored - The end the series has
 * @param at - The event as it stands
 * @param start - Its new start
 * @param alike - Whether it goes on repeating as it does, on the same days
 * @param days - The days its dates were read on
 * @returns The day, or undefined where the end sent covers what it should
 */
function lastOfUntil(
  sent: Wall,
  stored: Wall,
  at: Wall,
  start: Wall,
  alike: boolean,
  days: readonly (number | undefined)[],
): number | undefined {
  const [held, sends] = [covered(stored, at.clock), covered(sent, start.clock)];
  const early = held < stored.day;
  // Any other end before its day's event is somebody's own, or a date lost earlier.
  if (early && secondsOf(at.clock) - secondsOf(stored.clock) !== 1) return undefined;
  let last = alike || (early && sends > held) ? held : sends;
  // A last date that isn't there was deleted, and would come back at a new time.
  if (last > sends && !days.includes(last)) return undefined;
  // Moved past its end, the event itself would be gone.
  last = Math.max(last, start.day);
  return last === sends ? undefined : last;
}

/**
 * The last day to send for a series that ends after a count, changed from a later date on.
 *
 * A count that is changed still counts the whole series, as the number it replaces did: one more is
 * one date more. One chosen for a series that had none, or repeats otherwise now, goes as it is.
 *
 * @param next - The rule sent, without its end
 * @param asked - The count sent
 * @param at - The event as it stands
 * @param start - Its new start
 * @param alike - Whether it goes on repeating as it does
 * @param read - What the calendar said of the series
 * @returns The day, or undefined where it isn't certain, or the count is right as it is
 */
function lastOfCount(
  next: RRule.ParsedRRule,
  asked: number,
  at: Wall,
  start: Wall,
  alike: boolean,
  { rows, row }: SeriesRead,
): number | undefined {
  const stored = row.rrule ?? '';
  const before = RRule.parseRRule(stored);
  const held = Number(partOf(stored, 'COUNT'));
  const own = rows.filter(({ uid }) => uid === row.uid);
  // Up to 14.4 the store refuses a count for a series a file keeps in a time zone, which no row
  // tells, and takes an end. So whatever that would do to other dates of it has to be ruled out: a
  // deleted one came back at the new time, as its exclusion names the old one.
  if (!held || own.some(({ rrule }) => rrule !== stored)) return undefined;
  const days = [...new Set(own.map((each) => written(startOf(each))?.day ?? NaN))];
  if (days.length !== held) return undefined;
  // A file may exclude a date at another time, which no row shows, and a whole day would match it.
  if (!at.clock !== !start.clock) return undefined;
  // And the part before it then ends a day before the change by the clock Home Assistant's process
  // runs on. That may be 26 hours ahead, and a day or more behind from UTC+12 on, where the date
  // changed would stay beside the new one.
  if (days.includes(at.day - 1) || days.includes(at.day - 2)) return undefined;
  if (/\+1[2-4]:?\d\d$/.test(startOf(row))) return undefined;
  const [first, last] = [Math.min(...days), Math.max(...days)];
  // From its first date on, every version takes a count as it is sent.
  if (first === at.day || next.kind !== 'rule') return undefined;
  if (before.kind !== 'rule' || before.rule.freq !== next.rule.freq) return undefined;
  const { rule } = before;
  // A date a file adds may stand in for a deleted one.
  if (!days.every((day) => RRule.repeatsOn(rule, at.day, day))) return undefined;
  if (daysBetween(rule, first, last + 1) !== held) return undefined;
  // Moved to a day it doesn't repeat on, or among several, how many are left is anyone's guess.
  if (!RRule.repeatsOn(next.rule, start.day, start.day)) return undefined;
  if (alike && start.day !== at.day && next.rule.weekdays.length > 1) return undefined;
  // As many as it had before the change, or fewer, can't be meant of the whole.
  const more = days.filter((day) => day >= at.day).length + asked - held;
  return more < 1 ? undefined : nthDay(next.rule, start.day, more);
}

const startOf = ({ start }: SeriesRow): string => start.dateTime ?? start.date ?? '';

/**
 * Whether a series has dates past its count, which a file adds. From 14.5 on the store drops them
 * with the change, but for one the count sent happens to reach.
 *
 * @param stored - Its rule
 * @param count - How many dates that gives
 * @param stands - Where its dates were read
 * @returns Whether it has
 */
function exceeds(stored: string, count: number, stands: readonly (Wall | undefined)[]): boolean {
  const days = [...new Set(stands.map((each) => each?.day ?? NaN))];
  const rule = RRule.parseRRule(stored);
  const [first, last] = [Math.min(...days), Math.max(...days)];
  const slots = rule.kind === 'rule' ? daysBetween(rule.rule, first, last + 1) : 0;
  return Math.max(days.length, slots) > count;
}

/**
 * The rule to send for a change of this and all future events of a series Local Calendar keeps.
 *
 * @param sent - The rule as the draft writes it
 * @param draft - The draft
 * @param original - The draft the popover opened with
 * @param read - What the calendar said of the series
 * @returns The rule, or undefined to leave it out, which keeps the one the series has
 */
export function futureRule(
  sent: string | undefined,
  draft: Draft,
  original: Draft,
  read: SeriesRead,
): string | undefined {
  const { rows, row, timeZone } = read;
  const stored = row.rrule;
  const { allDay } = draft.times;
  const at = written(startOf(row));
  const start = allDay
    ? written(Times.dateValue(draft.times.start))
    : wallIn(timeZone, draft.times.start);
  if (!sent || !stored || !at || !start) return sent;
  // Of days alone can it be told which are left. A rule may have several times on one, and a file
  // add dates at others, which only its rows show.
  if (![sent, stored].every((rule) => DAYS_ALONE.test(rule))) return sent;

  const own = rows.filter(({ uid, rrule }) => uid === row.uid && rrule === stored);
  const stands = own.map((each) => written(startOf(each)));
  const asked = Number(partOf(sent, 'COUNT'));
  if (sent === stored && start.day === at.day && start.clock === at.clock) {
    return asked && !exceeds(stored, asked, stands) ? undefined : sent;
  }
  // The date it stands on in its series, on that one's own clock.
  const slot = written(row.recurrence_id);
  if (slot?.day !== at.day || slot.clock !== at.clock) return sent;
  const once = new Set(own.map(startOf)).size === new Set(stands.map((each) => each?.day)).size;
  if (!once || stands.some((each) => each?.clock !== at.clock)) return sent;

  const alike = repeatOf(draft) === repeatOf(original);
  const plain = sent.replace(/(^|;)(?:COUNT|UNTIL)=[^;]*/gi, '').replace(/^;/, '');
  const next = RRule.parseRRule(plain);
  let last: number | undefined;
  if (asked) {
    last = lastOfCount(next, asked, at, start, alike, read);
  } else {
    const [ends, held] = [partOf(sent, 'UNTIL'), partOf(stored, 'UNTIL')];
    // An end in UTC is that of a series kept in a zone.
    if (!ends || !held || /Z$/i.test(held) || endOf(draft) !== endOf(original)) return sent;
    const instant = /Z$/i.test(ends) && ends.replace(/^(.{4})(..)(..T..)(..)/, '$1-$2-$3:$4:');
    const [end, until] = [
      instant ? wallIn(timeZone, Zone.parse(instant)) : written(ends),
      written(held),
    ];
    if (!end || !until) return sent;
    const same = alike && start.day === at.day;
    const on = next.kind === 'rule' && RRule.repeatsOn(next.rule, start.day, start.day);
    if (!same && !on) return sent;
    const days = stands.map((each) => each?.day);
    last = lastOfUntil(end, until, at, start, same, days);
  }
  if (last === undefined) return sent;
  const day = new Date(last * DAY).toISOString().slice(0, 10).replace(/-/g, '');
  return `${plain};UNTIL=${day}${allDay ? '' : 'T235959'}`;
}
