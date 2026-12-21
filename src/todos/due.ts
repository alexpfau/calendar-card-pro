import { Zone } from './zone';
/**
 * A to-do's due, read from the one field Home Assistant sends in three shapes (spec §3.2), and
 * what it means at a given moment: overdue, due today, due soon.
 *
 * A date-only value is a civil date with no zone, placed on that local day and never parsed
 * with `new Date('YYYY-MM-DD')`, which reads UTC midnight and lands a day early west of
 * Greenwich. A datetime with an offset is an instant; one without is local wall time.
 * On lists that store dates, exactly 23:59:59 in the browser's zone is a date-only placeholder.
 *
 * Days are counted as civil dates, differenced in UTC from local fields, so a day with a clock
 * change counts once, and a day with no 00:00, as the Azores' spring day has, still starts where
 * the card's other days do (`utils/dates.ts`, which this file cannot import).
 */

/** A to-do's due: none, a civil date, or an instant in epoch milliseconds. */
export type Due =
  | { readonly kind: 'none' }
  | { readonly kind: 'date'; readonly y: number; readonly m: number; readonly d: number }
  | { readonly kind: 'datetime'; readonly at: number };

/** No due. */
export const NO_DUE: Due = Object.freeze({ kind: 'none' });

// Keep the provider's instant for a move without changing the civil date shared with the card.
const placeholders = new WeakMap<Due, number>();

/**
 * Returns the instant a provider sent for a date-only placeholder, if any.
 *
 * @param due - The parsed due
 * @returns The original epoch milliseconds
 */
export function placeholderInstant(due: Due): number | undefined {
  return placeholders.get(due);
}

/** What a due means at a moment, for an open or a completed item. */
export interface DueState {
  /** The local day it falls on, as `YYYY-MM-DD`; absent when undated. */
  readonly dayKey?: string;
  /** Open, and due on an earlier local day. */
  readonly overdue: boolean;
  /** Open, timed today, and at or past its due instant. */
  readonly timePassed: boolean;
  /** Open, on today's date. */
  readonly dueToday: boolean;
  /** Open, on one of the seven days after today. */
  readonly dueSoon: boolean;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

/**
 * Whether three numbers are a real calendar date.
 *
 * @param y - Year
 * @param m - Month, 1 to 12
 * @param d - Day of the month
 * @returns Whether that date exists
 */
function realDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Reads a due as Home Assistant sends it: `null`, `YYYY-MM-DD`, or an ISO datetime.
 *
 * @param value - The item's `due`
 * @param storesDates - Whether the list can store a date without a time
 * @returns The due; none for anything absent or unreadable, which then draws as undated
 */
export function parseDue(value: unknown, storesDates = false): Due {
  if (typeof value !== 'string') return NO_DUE;
  const text = value.trim();
  const date = DATE.exec(text);
  if (date) {
    const [y, m, d] = [Number(date[1]), Number(date[2]), Number(date[3])];
    return realDate(y, m, d) ? { kind: 'date', y, m, d } : NO_DUE;
  }
  const time = DATETIME.exec(text);
  if (!time) return NO_DUE;
  const [y, m, d, hh, mm, ss] = [1, 2, 3, 4, 5, 6].map((index) => Number(time[index] ?? 0));
  if (!realDate(y, m, d) || hh > 23 || mm > 59 || ss > 59) return NO_DUE;
  const fraction = time[7] ?? '';
  const ms = Number(fraction.slice(0, 3).padEnd(3, '0'));
  const zone = time[8];
  let offset = 0;
  if (zone && zone.toUpperCase() !== 'Z') {
    const digits = zone.slice(1).replace(':', '');
    offset = (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2) || 0)) * 60_000;
    if (zone[0] === '-') offset = -offset;
  }
  const local = zone
    ? new Date(Date.UTC(y, m - 1, d, hh, mm, ss, ms) - offset)
    : Zone.at(y, m - 1, d, hh, mm, ss, ms);
  if (
    storesDates &&
    Zone.hours(local) === 23 &&
    Zone.minutes(local) === 59 &&
    Zone.seconds(local) === 59 &&
    !/[1-9]/.test(fraction)
  ) {
    const due: Due = {
      kind: 'date',
      y: Zone.year(local),
      m: Zone.month(local) + 1,
      d: Zone.date(local),
    };
    placeholders.set(due, local.getTime());
    return due;
  }
  return { kind: 'datetime', at: local.getTime() };
}

/**
 * A civil date's day number, for counting days across clock changes.
 *
 * @param y - Year
 * @param m - Month, 1 to 12
 * @param d - Day of the month
 * @returns Days since the epoch, as a calendar would count them
 */
function civilDay(y: number, m: number, d: number): number {
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * A due's local calendar date, or null when undated.
 *
 * @param due - The due
 * @returns Its year, month (1 to 12) and day
 */
function dueDate(due: Due): readonly [number, number, number] | null {
  if (due.kind === 'date') return [due.y, due.m, due.d];
  if (due.kind !== 'datetime') return null;
  const at = new Date(due.at);
  return [Zone.year(at), Zone.month(at) + 1, Zone.date(at)];
}

/**
 * An open due is overdue from the first moment of the day after its local date, timed or not.
 * A time passed today stays due today. Due soon is one of the next seven days.
 *
 * @param due - The due
 * @param open - Whether the item is open; a "no status" item counts as open
 * @param now - The moment, in epoch milliseconds
 * @returns Its day and flags
 */
export function dueState(due: Due, open: boolean, now: number): DueState {
  const date = dueDate(due);
  if (!date) return { overdue: false, timePassed: false, dueToday: false, dueSoon: false };
  const [y, m, d] = date;
  const dayKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (!open) return { dayKey, overdue: false, timePassed: false, dueToday: false, dueSoon: false };
  const today = new Date(now);
  const days =
    civilDay(y, m, d) - civilDay(Zone.year(today), Zone.month(today) + 1, Zone.date(today));
  return {
    dayKey,
    overdue: days < 0,
    timePassed: days === 0 && due.kind === 'datetime' && now >= due.at,
    dueToday: days === 0,
    dueSoon: days >= 1 && days <= 7,
  };
}

/** The longest delay `setTimeout` keeps; a longer one fires at once. */
export const LONGEST_TIMER = 2 ** 31 - 1;

/**
 * When the flags of {@link dueState} next change for some item: the next local midnight, or the
 * earliest future instant an open timed item falls due, whichever is sooner.
 *
 * @param dues - The dues of the open items
 * @param now - The moment, in epoch milliseconds
 * @returns Milliseconds until then, at most {@link LONGEST_TIMER}
 */
export function nextBoundary(dues: Iterable<Due>, now: number): number {
  const today = new Date(now);
  let next = Zone.at(Zone.year(today), Zone.month(today), Zone.date(today) + 1).getTime();
  for (const due of dues) {
    if (due.kind === 'datetime' && due.at > now && due.at < next) next = due.at;
  }
  return Math.min(next - now, LONGEST_TIMER);
}

/**
 * The `step` attribute of a to-do's time field, in seconds: `minute_step`, or a minute while the
 * field holds a minute off it, so a time off the step shows and saves as it is. The twin of
 * `config/minute-step.ts` › `fieldStep`, which `todos.js` may not import; `tests/minute-step.test.ts`
 * holds the two equal.
 *
 * It reads `minuteStep` as given, unlike its twin, which validates it: the card's configuration has
 * been through `normalizeNumericOptions` before `todos.js` reads it, so it is always one of
 * `MINUTE_STEPS`. `tests/minute-step.test.ts` holds the two equal for written values of any kind,
 * this one fed what normalization makes of them.
 *
 * @param value - What the field holds, `HH:mm`, or empty
 * @param minuteStep - The card's `minute_step`, already validated
 * @returns The step in seconds
 */
export function timeFieldStep(value: string, minuteStep: number): number {
  const minutes = /^\d{2}:(\d{2})/.exec(value)?.[1];
  return minutes !== undefined && Number(minutes) % minuteStep !== 0 ? 60 : minuteStep * 60;
}
