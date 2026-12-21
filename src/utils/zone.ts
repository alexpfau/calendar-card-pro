/**
 * The card's time zone (backlog item 900, #1496): every wall-clock reading and every calendar day
 * the card works out goes through this module, and nothing else in `src/` reads a `Date`'s local
 * fields (the `zone/local-time` lint rule).
 *
 * While the card draws in the browser's own zone, which is every card on Home Assistant's default
 * profile, each function here is the native `Date` call it stands for, with the same arguments:
 * the card does what it did before this module existed, byte for byte
 * (`tests/zone-local-identity.dst.test.ts`). Only when the profile asks for the server's zone from
 * a browser in another does `zone-loader.ts` load `zone.js` and hand this module that zone's
 * engine, and then the same functions read and build wall clocks there.
 *
 * Imports nothing at run time, like `dates.ts`, which the editor and `config/view.ts` use.
 */

import type { WallFields, ZoneEngine } from '../zone/types';

/** The engine the card draws with, or undefined for the browser's own zone. */
let engine: ZoneEngine | undefined;

/** Bumped on every switch, so a card can tell its processed days were worked out in another zone. */
let revision = 0;

const listeners = new Set<() => void>();

//-----------------------------------------------------------------------------
// STATE
//-----------------------------------------------------------------------------

/**
 * The zone the card draws in, as a key for anything kept per zone: empty for the browser's own,
 * so a key built before this module existed stays what it was.
 *
 * @returns The zone's name, or `''`
 */
export function key(): string {
  return engine?.name ?? '';
}

/**
 * How many times the zone has changed; a card compares it with the one its days were worked out
 * under.
 *
 * @returns The revision
 */
export function currentRevision(): number {
  return revision;
}

/**
 * Switches the zone the card draws in. Only `zone-loader.ts` and tests call this.
 *
 * @param next - A zone's engine, or undefined for the browser's own zone
 */
export function use(next: ZoneEngine | undefined): void {
  if (next === engine) return;
  engine = next;
  revision += 1;
  for (const listener of [...listeners]) listener();
}

/**
 * Tells a listener whenever the zone changes, so a card that has not seen the new `hass` yet still
 * draws again.
 *
 * @param listener - Called after each switch
 * @returns Stops listening
 */
export function onChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

//-----------------------------------------------------------------------------
// READING
//-----------------------------------------------------------------------------

function wall(date: Date): WallFields {
  return engine!.fields(date.getTime());
}

/** `date.getFullYear()`, in the card's zone. */
export function year(date: Date): number {
  return engine ? wall(date).year : date.getFullYear();
}

/** `date.getMonth()`, in the card's zone: 0 for January. */
export function month(date: Date): number {
  return engine ? wall(date).month : date.getMonth();
}

/** `date.getDate()`, in the card's zone. */
export function date(date: Date): number {
  return engine ? wall(date).date : date.getDate();
}

/** `date.getDay()`, in the card's zone: 0 for Sunday. */
export function day(date: Date): number {
  return engine ? wall(date).day : date.getDay();
}

/** `date.getHours()`, in the card's zone. */
export function hours(date: Date): number {
  return engine ? wall(date).hours : date.getHours();
}

/** `date.getMinutes()`, in the card's zone. */
export function minutes(date: Date): number {
  return engine ? wall(date).minutes : date.getMinutes();
}

/** `date.getSeconds()`, in the card's zone. */
export function seconds(date: Date): number {
  return engine ? wall(date).seconds : date.getSeconds();
}

/** `date.getMilliseconds()`, in the card's zone. */
export function milliseconds(date: Date): number {
  return engine ? wall(date).milliseconds : date.getMilliseconds();
}

/**
 * `date.getTimezoneOffset()`, in the card's zone: minutes west of UTC, truncated toward zero as
 * the browser truncates an offset with seconds in it.
 */
export function offset(date: Date): number {
  if (!engine) return date.getTimezoneOffset();
  const east = engine.offset(date.getTime());
  return Number.isNaN(east) ? NaN : Math.trunc(-east / 60_000) + 0;
}

/** `a.toDateString() === b.toDateString()`, in the card's zone: the same calendar day. */
export function sameDay(a: Date, b: Date): boolean {
  if (!engine) return a.toDateString() === b.toDateString();
  // Two invalid dates both read "Invalid Date", so natively they are the same day.
  const invalid = Number.isNaN(a.getTime());
  if (invalid || Number.isNaN(b.getTime())) return invalid && Number.isNaN(b.getTime());
  const x = wall(a);
  const y = wall(b);
  return x.year === y.year && x.month === y.month && x.date === y.date;
}

//-----------------------------------------------------------------------------
// BUILDING
//-----------------------------------------------------------------------------

/** The local constructor's fields, in its order, for those a caller left out. */
const FIELD_DEFAULTS = [1970, 0, 1, 0, 0, 0, 0] as const;

/**
 * `new Date(year, month, …)`, in the card's zone: overflow carried over, a year from 0 to 99 read
 * as 1900 to 1999, a time the clock skips pushed forward by the gap and a time it reads twice the
 * first. Fields are passed on as given, so an explicit `undefined` is NaN, as it is natively.
 */
export function at(
  year: number,
  month: number,
  ...rest: [date?: number, hours?: number, minutes?: number, seconds?: number, ms?: number]
): Date {
  if (!engine) return new Date(year, month, ...(rest as number[]));
  const fields: number[] = [...FIELD_DEFAULTS];
  [year, month, ...rest].forEach((value, i) => (fields[i] = Number(value)));
  return new Date(
    engine.instant(
      Date.UTC(fields[0], fields[1], fields[2], fields[3], fields[4], fields[5], fields[6]),
    ),
  );
}

/**
 * A wall reading taken as UTC, from fields with the year as written, as the native setters and
 * ISO parsing take it (the constructor and `Date.UTC` read 0 to 99 as 1900 to 1999): every field
 * truncated and its overflow carried over, as the local fields would be.
 */
function exactWall(fields: ReadonlyArray<number>): number {
  const wall = new Date(0);
  wall.setUTCFullYear(fields[0], fields[1], fields[2]);
  return wall.setUTCHours(fields[3], fields[4], fields[5], fields[6]);
}

/**
 * Rebuilds a date from its fields in the card's zone with some replaced, as a native setter does,
 * and returns the new time value. Unknown fields are read from the date; one passed as
 * `undefined` makes it NaN, as natively.
 */
function rebuild(target: Date, from: number, values: ReadonlyArray<number | undefined>): number {
  const time = target.getTime();
  let fields: number[];
  if (Number.isNaN(time)) {
    // Every setter keeps an invalid date invalid but setFullYear, which starts it from a wall
    // clock reading 1970-01-01 00:00 (the specification's "set t to +0", read as local time).
    if (from !== 0) return target.setTime(NaN);
    fields = [...FIELD_DEFAULTS];
  } else {
    const f = engine!.fields(time);
    fields = [f.year, f.month, f.date, f.hours, f.minutes, f.seconds, f.milliseconds];
  }
  values.forEach((value, i) => (fields[from + i] = Number(value)));
  return target.setTime(engine!.instant(exactWall(fields)));
}

/** `date.setFullYear(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setFullYear(
  date: Date,
  ...values: [year: number, month?: number, day?: number]
): number {
  return engine ? rebuild(date, 0, values) : date.setFullYear(...(values as [number]));
}

/** `date.setMonth(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setMonth(date: Date, ...values: [month: number, day?: number]): number {
  return engine ? rebuild(date, 1, values) : date.setMonth(...(values as [number]));
}

/** `date.setDate(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setDate(date: Date, value: number): number {
  return engine ? rebuild(date, 2, [value]) : date.setDate(value);
}

/** `date.setHours(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setHours(
  date: Date,
  ...values: [hours: number, minutes?: number, seconds?: number, ms?: number]
): number {
  return engine ? rebuild(date, 3, values) : date.setHours(...(values as [number]));
}

/** `date.setMinutes(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setMinutes(
  date: Date,
  ...values: [minutes: number, seconds?: number, ms?: number]
): number {
  return engine ? rebuild(date, 4, values) : date.setMinutes(...(values as [number]));
}

/** `date.setSeconds(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setSeconds(date: Date, ...values: [seconds: number, ms?: number]): number {
  return engine ? rebuild(date, 5, values) : date.setSeconds(...(values as [number]));
}

/** `date.setMilliseconds(…)`, in the card's zone. Mutates `date`; returns its new time value. */
export function setMilliseconds(date: Date, value: number): number {
  return engine ? rebuild(date, 6, [value]) : date.setMilliseconds(value);
}

//-----------------------------------------------------------------------------
// PARSING AND FORMATTING
//-----------------------------------------------------------------------------

/** An ISO 8601 date-time, and the zone it names if it names one. */
const ISO_DATE_TIME =
  /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*([zZ]|[+-]\d{2}(?::?\d{2})?)?$/;

/**
 * `new Date(text)`, with an ISO 8601 date-time that names no zone read as wall time in the card's
 * zone.
 *
 * What it reads in the card's zone is exactly ISO 8601's wall time, `YYYY-MM-DDTHH:MM[:SS[.sss]]`
 * with no zone, by the browser's own rules for rollover, `24:00` and fractions, and only where the
 * browser reads the string at all. Everything else is read as the browser reads it: a date-time
 * with `Z` or an offset names its moment, an ISO date with no time is UTC midnight in every
 * browser, and any other form is left to the browser, which is the one thing that reads it in the
 * browser's zone. Home Assistant writes ISO 8601 throughout, and so does the card.
 *
 * @param text - What to read
 * @returns The date, invalid where the browser reads none
 */
export function parse(text: string): Date {
  const native = new Date(text);
  if (!engine || Number.isNaN(native.getTime())) return native;
  const iso = ISO_DATE_TIME.exec(text.trim());
  if (!iso || iso[8]) return native;
  const fraction = (iso[7] ?? '').slice(0, 3).padEnd(3, '0');
  return new Date(
    engine.instant(
      exactWall([
        Number(iso[1]),
        Number(iso[2]) - 1,
        Number(iso[3]),
        Number(iso[4]),
        Number(iso[5]),
        Number(iso[6] ?? 0),
        Number(fraction),
      ]),
    ),
  );
}

/**
 * `Intl.DateTimeFormat` options for a reading of the wall clock, in the card's zone: the options
 * themselves for the browser's own zone, so a formatter built before this module existed is built
 * the same way, and with `timeZone` set for another.
 *
 * @param options - The formatter's options
 * @returns Options to build it with
 */
export function intl<T extends Intl.DateTimeFormatOptions>(options: T): T {
  return engine ? { ...options, timeZone: engine.name } : options;
}
