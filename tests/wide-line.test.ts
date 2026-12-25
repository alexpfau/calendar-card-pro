/**
 * The one wide line (`utils/wide-line.ts`), and Month's, which stands on it.
 *
 * The census reads every width from 280 to 1,400px, drawn fresh, growing and shrinking, against
 * the rule v7.3 shipped, written out here: a day was a seventh of the card less its inset and,
 * with week numbers, their 22px gutter, and once narrow had to grow 4px past `min_day_width`. The
 * widths at which the two differ are pinned, so a change to either side of the line shows up as
 * the widths it moves.
 */
import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as WideLine from '../src/utils/wide-line';

type Rule = (width: number, wasNarrow: boolean) => boolean;

const WIDTHS = Array.from({ length: 1400 - 280 + 1 }, (_, index) => 280 + index);

/** v7.3's rule. */
function shipped(minDayWidth: number, weekNumbers: boolean): Rule {
  return (width, wasNarrow) =>
    (width - 34 - (weekNumbers ? 22 : 0)) / 7 >= minDayWidth + (wasNarrow ? 4 : 0);
}

/** The widths at which a rule draws wide, each drawn fresh. */
const fresh = (rule: Rule) => WIDTHS.filter((width) => rule(width, false));

/** The widths at which a rule draws wide, one card resized through them in order. */
function resized(rule: Rule, widths: ReadonlyArray<number>): number[] {
  let narrow = false;
  return widths.filter((width) => !(narrow = !rule(width, narrow)));
}

/** The first and last width only one of the two rules draws wide at, or null where none differs. */
function moved(before: number[], after: number[]): [number, number] | null {
  const [a, b] = [new Set(before), new Set(after)];
  const differs = WIDTHS.filter((width) => a.has(width) !== b.has(width));
  if (differs.length === 0) return null;
  // One run without a gap, or the two ends would hide what lies between them.
  expect(differs[differs.length - 1] - differs[0]).toBe(differs.length - 1);
  return [differs[0], differs[differs.length - 1]];
}

describe('the line', () => {
  it('is 594px, and 622px for a card made narrow', () => {
    expect(WideLine.WIDE_LINE).toEqual({ holdPx: 594, enterPx: 622 });
    expect(WideLine.isWideAt(594, false)).toBe(true);
    expect(WideLine.isWideAt(593.9, false)).toBe(false);
    expect(WideLine.isWideAt(621.9, true)).toBe(false);
    expect(WideLine.isWideAt(622, true)).toBe(true);
  });

  it('keeps a band wider than a page’s scroll bar', () => {
    expect(Constants.UI.WIDE_LINE_BAND).toBeGreaterThan(17);
  });
});

describe('a form that needs more than width', () => {
  it('is taken away and given back by it alone, at any width that holds it', () => {
    const form = new WideLine.WideForm();
    form.fit(600, undefined, false);
    expect(form.narrow).toBe(true);
    form.fit(600, undefined, true);
    expect(form.narrow).toBe(false);
  });

  it('comes back at 622px once the narrow one was seen', () => {
    const form = new WideLine.WideForm();
    form.fit(500);
    const drawn = document.createElement('div');
    drawn.checkVisibility = () => true;
    form.seen(drawn);
    form.fit(610, undefined, true);
    expect(form.narrow).toBe(true);
    form.fit(622, undefined, false);
    expect(form.narrow).toBe(true);
    form.fit(622, undefined, true);
    expect(form.narrow).toBe(false);
  });
});

describe('Month’s line', () => {
  const line = (extra: Partial<Types.Config>) =>
    ViewConfig.monthWideLine(buildConfig({ view: 'month', ...extra }));

  it('is the one line at the defaults, with week numbers or without', () => {
    expect(line({})).toEqual(WideLine.WIDE_LINE);
    expect(line({ show_week_numbers: 'iso' })).toEqual(WideLine.WIDE_LINE);
    expect(line({ show_week_numbers: 'simple' })).toEqual(WideLine.WIDE_LINE);
  });

  it('moves with the author’s min_day_width, by the widths the docs give', () => {
    expect(line({ month: { min_day_width: 76 } })).toEqual({ holdPx: 566, enterPx: 594 });
    expect(line({ month: { min_day_width: 60 } })).toEqual({ holdPx: 454, enterPx: 482 });
    expect(line({ month: { min_day_width: 84 } })).toEqual({ holdPx: 622, enterPx: 650 });
  });
});

describe('Month against v7.3', () => {
  it('gives a card with week numbers its old widths back at 83.14px a day', () => {
    const line = ViewConfig.monthWideLine(
      buildConfig({ view: 'month', show_week_numbers: 'iso', month: { min_day_width: 83.14 } }),
    );
    const after: Rule = (width, wasNarrow) => WideLine.isWideAt(width, wasNarrow, line);
    expect(resized(after, WIDTHS)).toEqual(resized(shipped(80, true), WIDTHS));
    expect(fresh(after)).toEqual(fresh(shipped(80, true)));
  });

  it.each([80, 76, 60, 120, 100.5])('changes only week numbers, at %s px a day', (min) => {
    for (const weekNumbers of [false, true]) {
      const config = buildConfig({
        view: 'month',
        month: { min_day_width: min },
        show_week_numbers: weekNumbers ? 'iso' : null,
      } as Partial<Types.Config>);
      const line = ViewConfig.monthWideLine(config);
      const before = shipped(min, weekNumbers);
      const after: Rule = (width, wasNarrow) => WideLine.isWideAt(width, wasNarrow, line);
      const shrinking = [...WIDTHS].reverse();
      const hold = Math.ceil(line.holdPx);

      // Without week numbers nothing moves. With them, each width comes their gutter sooner.
      const gutter = (px: number): [number, number] | null => (weekNumbers ? [px, px + 21] : null);
      expect(moved(fresh(before), fresh(after))).toEqual(gutter(hold));
      expect(moved(resized(before, shrinking), resized(after, shrinking))).toEqual(gutter(hold));
      expect(moved(resized(before, WIDTHS), resized(after, WIDTHS))).toEqual(gutter(hold + 28));
    }
  });
});
