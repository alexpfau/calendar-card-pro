/**
 * `minute_step`: how far the minutes of a time field the card draws move at a time, in the event
 * popover's start and end and in a to-do's due time (issue #1123).
 *
 * It reaches each field as its `step` attribute, in seconds. Where the browser's own picker honors
 * it, the picker's minute column offers only multiples of it, and the arrow keys move by it. It
 * never narrows what can be typed or what a field keeps: a field whose minute is off the step, such
 * as an event's at 18:47 under 5-minute steps, steps by single minutes instead (`fieldStep`), so it
 * shows and saves its time as it is. Given the coarse step, the field would match `:invalid`, and a
 * picker offering only the step's minutes would hold no place for its own time, which a confirm
 * without a pick could replace. A field keeps the step it took focus with until it is left: a step
 * changed under Chromium's two-digit entry starts the minutes over. The editor's own time settings
 * are Home Assistant's selectors, which take no step, and are not reached.
 *
 * `todos.js` imports nothing outside `src/todos/` at run time, so its fields read the card's
 * configuration, which `normalizeNumericOptions` has already put through {@link toMinuteStep}, and
 * step through a twin of {@link fieldStep} (`todos/due.ts` › `timeFieldStep`).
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

/**
 * The `step` attribute of a time field, in seconds: the step written, or a minute while the field
 * holds a minute off it.
 *
 * @param value - What the field holds, `HH:mm`, or empty
 * @param minuteStep - The value written, read through {@link toMinuteStep}
 * @returns The step in seconds
 */
export function fieldStep(value: string, minuteStep: unknown): number {
  const step = toMinuteStep(minuteStep);
  const minutes = /^\d{2}:(\d{2})/.exec(value)?.[1];
  return minutes !== undefined && Number(minutes) % step !== 0 ? 60 : step * 60;
}
