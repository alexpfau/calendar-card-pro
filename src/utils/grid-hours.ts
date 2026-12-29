/**
 * The hours Grid shows, and the one its today is over at, from the times written for them.
 *
 * Apart from `grid.ts`, which imports `format.ts` and with it Day.js, so that the configuration and
 * the editor can read them too.
 */

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** Minutes in a day. A band may end here, meaning `24:00`. */
export const MINUTES_PER_DAY = 1440;

/** Fallback band, used when a configured bound cannot be parsed. */
export const DEFAULT_BAND_START = '07:00';

/** @see DEFAULT_BAND_START */
export const DEFAULT_BAND_END = '22:00';

/**
 * What an hour gets of the events area where the hours scroll through the whole day in a height of the
 * card's own, which the card measures and writes on the area.
 */
export const GRID_HOUR_PROPERTY = '--calendar-card-grid-hour';

/** What stays over the hour the hours open at, so its label is whole, in pixels. */
export const GRID_LEAD = 8;

//-----------------------------------------------------------------------------
// TIME OF DAY
//-----------------------------------------------------------------------------

/**
 * Two colon-separated pairs of digits, and nothing else.
 *
 * Shape only — the ranges are checked numerically below. Splitting the two concerns
 * keeps the `24:00` case an explicit branch that says what it is, rather than a third
 * alternative buried in the pattern where nothing explains why it exists. Anchored at
 * both ends so `"7:00am"` and `"09:00 "` are rejected outright instead of being
 * half-parsed into a plausible-looking wrong answer.
 */
const TIME_OF_DAY_SHAPE = /^(\d{2}):(\d{2})$/;

/**
 * Parse a `HH:mm` time of day into minutes from midnight.
 *
 * Minute precision rather than whole hours is close to free here and is strictly more
 * expressive: a band starting at `06:30` is a real thing to want, and an integer-hour
 * option cannot say it.
 *
 * `24:00` is accepted as the one time past the last clock reading of the day, because a
 * band has to be able to end at midnight. `24:30` is not — the exception exists to name
 * the end of the day, not to admit a 25th hour.
 *
 * @param value - Time of day as `HH:mm`, or `24:00` for the end of the day
 * @returns Minutes from midnight in `[0, 1440]`, or `null` when unparseable
 */
export function parseTimeOfDay(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  const shape = TIME_OF_DAY_SHAPE.exec(value);

  if (!shape) {
    return null;
  }

  const hours = Number(shape[1]);
  const minutes = Number(shape[2]);

  if (minutes > 59) {
    return null;
  }

  if (hours === 24) {
    return minutes === 0 ? MINUTES_PER_DAY : null;
  }

  return hours < 24 ? hours * 60 + minutes : null;
}

//-----------------------------------------------------------------------------
// BAND
//-----------------------------------------------------------------------------

/**
 * The slice of the day the grid draws, in minutes from midnight.
 */
export interface GridBand {
  /** Inclusive lower bound. */
  startMin: number;

  /** Exclusive upper bound; may be `1440`. */
  endMin: number;

  /** True when either configured bound was rejected and both fell back. */
  usedFallback: boolean;
}

/**
 * Resolve the visible band from two configured bounds.
 *
 * A bad bound resets **both**, rather than leaving one configured value paired with a
 * default. Half-honoring the config produces a band the user never asked for and
 * cannot recognize as a fallback — an unparseable start with a configured `23:00` end
 * would silently become a sixteen-hour band instead of the one they wrote.
 *
 * @param startTime - Configured start, as `HH:mm`
 * @param endTime - Configured end, as `HH:mm` or `24:00`
 * @returns The resolved band, flagged when it fell back
 */
export function resolveBand(startTime: string, endTime: string): GridBand {
  const startMin = parseTimeOfDay(startTime);
  const endMin = parseTimeOfDay(endTime);

  if (startMin === null || endMin === null || startMin >= endMin) {
    return {
      startMin: parseTimeOfDay(DEFAULT_BAND_START) as number,
      endMin: parseTimeOfDay(DEFAULT_BAND_END) as number,
      usedFallback: true,
    };
  }

  return { startMin, endMin, usedFallback: false };
}

//-----------------------------------------------------------------------------
// THE NEXT DAY
//-----------------------------------------------------------------------------

/** `next_day_at` for the default, and for the end of the hours shown. Any other value is a time. */
export const NEXT_DAY_AT = { midnight: 'midnight', lastHour: 'end_time' } as const;

/**
 * Whether `next_day_at` holds something the card can read: one of its two words, or a time.
 *
 * @param value - As written
 * @returns True where it does
 */
export const isNextDayAt = (value: unknown): value is string =>
  value === NEXT_DAY_AT.midnight ||
  value === NEXT_DAY_AT.lastHour ||
  parseTimeOfDay(value) !== null;

/**
 * The minute of the day from which Grid starts with the next day (`time_grid → next_day_at`).
 *
 * A time that isn't after the first hour shown would leave today no hour of its own, so it counts as
 * midnight, as `24:00` and hours that run until then do.
 *
 * @param at - `next_day_at`
 * @param band - The hours Grid shows
 * @returns The minute, or null for midnight
 */
export function nextDayMinute(at: string, band: GridBand): number | null {
  const minute = at === NEXT_DAY_AT.lastHour ? band.endMin : parseTimeOfDay(at);
  return minute !== null && minute > band.startMin && minute < MINUTES_PER_DAY ? minute : null;
}
