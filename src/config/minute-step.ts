/**
 * `minute_step`: which minutes the card's time picker offers (`rendering/time-picker.ts`), for an
 * event's start and end and a to-do's due time (issue #1123). The browser's own time fields took it
 * as their `step`, which iOS, Android and macOS leave out of their pickers.
 *
 * It never narrows what can be typed or what a field keeps: any minute can be typed, and a time off
 * the step, such as an event's at 18:47 under 5-minute steps, stays as it is until it is changed.
 * The editor's own time settings are Home Assistant's selectors, which take no step, and are not
 * reached.
 */

/** The steps offered, in minutes: each divides an hour, so every hour starts on a step. */
export const MINUTE_STEPS = [1, 5, 10, 15, 30] as const;

/** One of {@link MINUTE_STEPS}. */
export type MinuteStep = (typeof MINUTE_STEPS)[number];

/** Five minutes: a family's appointments are rarely on any other minute. */
export const DEFAULT_MINUTE_STEP: MinuteStep = 5;

/**
 * A written `minute_step` as the card reads it: one of {@link MINUTE_STEPS}, as a number or as the
 * text of one, else the fallback.
 *
 * @param value - The value as written
 * @param fallback - The step for anything else: the card's `DEFAULT_CONFIG` passes its own
 * @returns The step, in minutes
 */
export function toMinuteStep(value: unknown, fallback = DEFAULT_MINUTE_STEP): MinuteStep {
  const parsed =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : NaN;
  return (MINUTE_STEPS as ReadonlyArray<number>).includes(parsed)
    ? (parsed as MinuteStep)
    : fallback;
}
