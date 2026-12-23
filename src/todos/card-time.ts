/**
 * The card's one way of writing a clock reading (`utils/format.ts` › `formatTime`), as `todos.js`
 * reaches it: the very function, handed over in the kit, since nothing outside `src/todos/` may
 * enter this bundle. Every to-do time is written through it, so a to-do's time reads as the events
 * beside it do, `time_24h` and `time_two_digit_hours` included, on every surface (backlog item 594).
 */

/** A clock reading as the card writes an event's: the card's rule, once {@link useCardTime} ran. */
export let cardTime: (
  date: Date,
  use24h: boolean,
  twoDigitHours: boolean,
  language: string,
) => string = () => {
  throw new Error('todos.js wrote a time before its kit arrived');
};

/**
 * A line with its 12-hour readings laid out as the card lays out an event's
 * (`utils/format.ts` › `isolateClockReadings`), once {@link useCardTime} ran.
 */
export let cardReadings: (text: string) => string = () => {
  throw new Error('todos.js laid out a time before its kit arrived');
};

/**
 * A day and its time as the event popover's closed date row says them
 * (`utils/paging.ts` › `dayTime`), once {@link useCardTime} ran.
 */
export let cardDayTime: (
  day: Date,
  time: string,
  language: string,
  now: Date,
  separator: string,
) => string = () => {
  throw new Error('todos.js wrote a day before its kit arrived');
};

/**
 * Takes the card's rules from its kit.
 *
 * @param rule - `formatTime` from the card
 * @param readings - `isolateClockReadings` from the card
 * @param dayTime - `dayTime` from the card
 */
export function useCardTime(
  rule: typeof cardTime,
  readings: typeof cardReadings,
  dayTime: typeof cardDayTime,
): void {
  cardTime = rule;
  cardReadings = readings;
  cardDayTime = dayTime;
}
