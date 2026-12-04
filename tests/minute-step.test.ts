import { describe, expect, it } from 'vitest';

import { MINUTE_STEPS, fieldStep, toMinuteStep } from '../src/config/minute-step';
import { timeFieldStep } from '../src/todos/due';

/**
 * `minute_step` (issue #1123): what a written value reads as, and the `step` each time field takes.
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

  it('steps a field by the step, or by single minutes while it holds a minute off it', () => {
    expect(fieldStep('18:45', 5)).toBe(300);
    expect(fieldStep('18:47', 5)).toBe(60);
    expect(fieldStep('18:30', 15)).toBe(900);
    expect(fieldStep('18:20', 15)).toBe(60);
    expect(fieldStep('', 15)).toBe(900);
    expect(fieldStep('18:47', 1)).toBe(60);
  });

  // todos.js steps through a twin it may import: the two must agree on every minute of every step.
  it('agrees with the to-do fields’ twin on every step and minute', () => {
    const disagree: string[] = [];
    for (const step of MINUTE_STEPS) {
      for (const value of [
        '',
        ...Array.from({ length: 60 }, (_, m) => `09:${String(m).padStart(2, '0')}`),
      ]) {
        if (fieldStep(value, step) !== timeFieldStep(value, step))
          disagree.push(`${step} ${value}`);
      }
    }
    expect(disagree).toEqual([]);
  });
});
