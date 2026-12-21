/**
 * The time-zone engine `zone.js` ships (backlog item 900): wall clocks in one IANA zone, read and
 * built through `Intl.DateTimeFormat`, for a card whose Home Assistant profile asks for the
 * server's zone from a browser in another.
 *
 * It imports nothing at run time (`zoneGraph` in `rollup.config.mjs`), and the card loads it only
 * when the zone it must draw in is not the browser's own (`utils/zone-loader.ts`).
 *
 * One sign convention throughout: an offset is east positive, in exact milliseconds, so a moment's
 * wall clock is `instant + offset` and the moment of a wall clock is `wall − offset`. Seconds of
 * local mean time survive (Paris before 1911 read `+00:09:21`), as the browser's own fields keep
 * them.
 *
 * Offsets are read once per UTC hour and kept: the hour's first and last whole second are read,
 * and where they differ the change between them is found to the second. That rests on no zone
 * changing its clocks twice within one UTC hour. Every zone `Intl` knew when this was written,
 * read every 15 minutes from 1900 to 2040, changed 26,850 times, and no two changes of one zone
 * came within 75 minutes of each other. A fixed bucket alone would not be correct: Monrovia
 * changed at 00:44:30 UTC on 1972-01-07.
 */

import type { WallFields, ZoneEngine } from './types';

const SECOND = 1000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** How many hours an engine keeps before it starts again; a grid month reads a few hundred. */
const KEPT_HOURS = 20_000;

const NO_FIELDS: WallFields = {
  year: NaN,
  month: NaN,
  date: NaN,
  day: NaN,
  hours: NaN,
  minutes: NaN,
  seconds: NaN,
  milliseconds: NaN,
};

/**
 * The engine for a zone.
 *
 * @param name - An IANA zone name
 * @returns The engine, or null where `Intl` does not know the zone
 */
export function createZoneEngine(name: string): ZoneEngine | null {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: name,
      hourCycle: 'h23',
      era: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
  } catch {
    return null;
  }

  /** The offset at a whole second, as `Intl` reads the wall clock there. */
  const read = (second: number): number => {
    let year = 0;
    let month = 1;
    let date = 1;
    let hours = 0;
    let minutes = 0;
    let seconds = 0;
    let beforeChrist = false;
    try {
      for (const { type, value } of format.formatToParts(second)) {
        if (type === 'year') year = Number(value);
        else if (type === 'month') month = Number(value);
        else if (type === 'day') date = Number(value);
        // Some engines have written midnight as 24 even under h23.
        else if (type === 'hour') hours = Number(value) % 24;
        else if (type === 'minute') minutes = Number(value);
        else if (type === 'second') seconds = Number(value);
        else if (type === 'era') beforeChrist = value.startsWith('B');
      }
    } catch {
      return NaN;
    }
    const wall = new Date(Date.UTC(2000, month - 1, date, hours, minutes, seconds));
    // Set apart, since `Date.UTC` reads years 0 to 99 as 1900 to 1999.
    wall.setUTCFullYear(beforeChrist ? 1 - year : year);
    return wall.getTime() - second;
  };

  /** Per UTC hour: the offset before and after its change, and the change, or the hour's end. */
  const hours = new Map<number, readonly [number, number, number]>();

  const offset = (instant: number): number => {
    if (!Number.isFinite(instant)) return NaN;
    const start = Math.floor(instant / HOUR) * HOUR;
    let hour = hours.get(start);
    if (hour === undefined) {
      const last = start + HOUR - SECOND;
      const before = read(start);
      const after = read(last);
      let change = start + HOUR;
      if (before !== after) {
        // The first whole second reading `after`: `low` always reads `before`, `high` `after`.
        let low = start;
        let high = last;
        while (high - low > SECOND) {
          const middle = low + Math.floor((high - low) / 2 / SECOND) * SECOND;
          if (read(middle) === before) low = middle;
          else high = middle;
        }
        change = high;
      }
      if (hours.size >= KEPT_HOURS) hours.clear();
      hour = [before, after, change];
      hours.set(start, hour);
    }
    return instant < hour[2] ? hour[0] : hour[1];
  };

  const fields = (instant: number): WallFields => {
    const wall = new Date(instant + offset(instant));
    if (Number.isNaN(wall.getTime())) return NO_FIELDS;
    return {
      year: wall.getUTCFullYear(),
      month: wall.getUTCMonth(),
      date: wall.getUTCDate(),
      day: wall.getUTCDay(),
      hours: wall.getUTCHours(),
      minutes: wall.getUTCMinutes(),
      seconds: wall.getUTCSeconds(),
      milliseconds: wall.getUTCMilliseconds(),
    };
  };

  const instant = (
    year: number,
    month: number,
    date: number,
    hoursOfDay: number,
    minutes: number,
    seconds: number,
    milliseconds: number,
  ): number => {
    const wall = Date.UTC(year, month, date, hoursOfDay, minutes, seconds, milliseconds);
    if (Number.isNaN(wall)) return NaN;
    // The offsets a day either side are the two a change near this wall time can be between.
    const early = wall - offset(wall - DAY);
    const late = wall - offset(wall + DAY);
    const reads = (moment: number): boolean => moment + offset(moment) === wall;
    if (reads(early)) return reads(late) ? Math.min(early, late) : early;
    if (reads(late)) return late;
    // Skipped: the earlier offset carries the time forward by the gap.
    return early;
  };

  return { name: format.resolvedOptions().timeZone, offset, fields, instant };
}
