import { describe, expect, it } from 'vitest';

import { toMinuteStep } from '../src/config/minute-step';

/**
 * `minute_step` (issue #1123): what a written value reads as. `time-picker.test.ts` holds
 * what the picker offers for it.
 */
describe('minute_step', () => {
  it.each([
    [5, 5],
    [30, 30],
    ['15', 15],
    [' 1 ', 1],
    [7, 5],
    [0, 5],
    ['5 minutes', 5],
    [null, 5],
    [undefined, 5],
    [[1], 5],
    [{ toString: 1 }, 5],
    [true, 5],
  ])('reads %j as %d', (value, step) => {
    expect(toMinuteStep(value)).toBe(step);
  });
});
