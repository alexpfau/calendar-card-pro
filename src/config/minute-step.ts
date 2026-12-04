/**
 * `minute_step`: how far the minutes of a time field the card draws move at a time, in the event
 * popover's start and end and in a to-do's due time (issue #1123).
 *
 * It reaches each field as its `step` attribute, in seconds. Where the browser's own picker honors
 * it, the picker's minute column offers only multiples of it, and the arrow keys move by it. It
 * never narrows what can be typed or what a field keeps: a time off the step, such as an event at
 * 18:47 under 5-minute steps, shows and saves as it is, the field merely matching `:invalid`, which
 * nothing the card draws reads, and no form of the card submits through the browser's validation.
 *
 * `todos.js` imports nothing outside `src/todos/` at run time, so its fields read the card's
 * configuration, which `normalizeNumericOptions` has already put through {@link toMinuteStep}.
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
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  return (MINUTE_STEPS as ReadonlyArray<number>).includes(parsed)
    ? (parsed as MinuteStep)
    : fallback;
}

/**
 * The `step` attribute of a time field, in seconds, for a written `minute_step`.
 *
 * @param value - The value as written, read through {@link toMinuteStep}
 * @returns The step in seconds
 */
export function stepSeconds(value: unknown): number {
  return toMinuteStep(value) * 60;
}
