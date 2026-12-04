import { describe, expect, it } from 'vitest';

import * as Config from '../src/config/config';
import { MINUTE_STEPS, fieldStep, toMinuteStep } from '../src/config/minute-step';
import type * as Types from '../src/config/types';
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

  // The twin takes the step unvalidated, as normalization hands it the card's: fed what
  // normalization makes of any written value, it agrees with the card's, which validates its own.
  it.each([5, 7, 0, -5, '15', ' 30 ', 'x', null, undefined, [1], { toString: 1 }, true, 2.5])(
    'agrees with the card’s step for minute_step %j, once normalized',
    (written) => {
      const normalized = Config.normalizeNumericOptions({
        ...Config.DEFAULT_CONFIG,
        minute_step: written,
      } as unknown as Types.Config).minute_step;
      expect(MINUTE_STEPS).toContain(normalized);
      for (const value of ['', '09:00', '09:07', '09:15', '09:30', '09:47']) {
        expect(timeFieldStep(value, normalized), value).toBe(fieldStep(value, written));
      }
    },
  );
});
