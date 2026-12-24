/**
 * The one wide line (`utils/wide-line.ts`), and Month's, which stands on it.
 *
 * The census reads every width from 280 to 1,400px, drawn fresh, growing and shrinking, against
 * the rule v7.3 shipped, written out here: a day was a seventh of the card less its inset and,
 * with week numbers, their 22px gutter, and once narrow had to grow 4px past `min_day_width`. The
 * widths at which the two differ are pinned, so a change to either side of the line shows up as
 * the widths it moves. Which of the line's widths starts a fresh card is one constant
 * (`UI.WIDE_LINE_FRESH`), so the census runs under both.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as WideLine from '../src/utils/wide-line';

type Rule = (width: number, wasWide: boolean | null) => boolean;

const WIDTHS = Array.from({ length: 1400 - 280 + 1 }, (_, index) => 280 + index);

/** v7.3's rule: a fresh card counted as wide. */
function shipped(minDayWidth: number, weekNumbers: boolean): Rule {
  return (width, wasWide) =>
    (width - 34 - (weekNumbers ? 22 : 0)) / 7 >= minDayWidth + (wasWide === false ? 4 : 0);
}

/** The widths at which a rule draws wide, each drawn fresh. */
const fresh = (rule: Rule) => WIDTHS.filter((width) => rule(width, null));

/** The widths at which a rule draws wide, one card resized through them in order. */
function resized(rule: Rule, widths: ReadonlyArray<number>): number[] {
  let wide: boolean | null = null;
  return widths.filter((width) => (wide = rule(width, wide)));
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
  it('is entered at 622px and held to 594px', () => {
    expect(WideLine.WIDE_LINE).toEqual({ holdPx: 594, enterPx: 622 });
    expect(WideLine.isWideAt(594, true)).toBe(true);
    expect(WideLine.isWideAt(593.9, true)).toBe(false);
    expect(WideLine.isWideAt(621.9, false)).toBe(false);
    expect(WideLine.isWideAt(622, false)).toBe(true);
  });

  it('draws a fresh card by the one constant, whatever the line', () => {
    for (const line of [WideLine.WIDE_LINE, WideLine.wideLineFrom(454)]) {
      const from = line[Constants.UI.WIDE_LINE_FRESH];
      expect(WideLine.freshWidePx(line)).toBe(from);
      expect(WideLine.isWideAt(from, null, line)).toBe(true);
      expect(WideLine.isWideAt(from - 1, null, line)).toBe(false);
    }
  });

  it('keeps a band wider than a page’s scroll bar', () => {
    expect(Constants.UI.WIDE_LINE_BAND).toBeGreaterThan(17);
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
  });
});

describe.each(['holdPx', 'enterPx'] as const)('Month against v7.3, fresh from %s', (from) => {
  const ui = Constants.UI as { WIDE_LINE_FRESH: keyof WideLine.WideLine };
  const kept = ui.WIDE_LINE_FRESH;
  beforeEach(() => {
    ui.WIDE_LINE_FRESH = from;
  });
  afterEach(() => {
    ui.WIDE_LINE_FRESH = kept;
  });

  it.each([80, 76, 60, 120, 100.5])('changes only what it means to, at %s px a day', (min) => {
    for (const weekNumbers of [false, true]) {
      const config = buildConfig({
        view: 'month',
        month: { min_day_width: min },
        show_week_numbers: weekNumbers ? 'iso' : null,
      } as Partial<Types.Config>);
      const line = ViewConfig.monthWideLine(config);
      const before = shipped(min, weekNumbers);
      const after: Rule = (width, wasWide) => WideLine.isWideAt(width, wasWide, line);
      const shrinking = [...WIDTHS].reverse();
      const hold = Math.ceil(line.holdPx);

      // Without week numbers a resize changes nothing. With them, each width comes 22px sooner.
      const gutter = (px: number): [number, number] | null => (weekNumbers ? [px, px + 21] : null);
      expect(moved(resized(before, WIDTHS), resized(after, WIDTHS))).toEqual(gutter(hold + 28));
      expect(moved(resized(before, shrinking), resized(after, shrinking))).toEqual(gutter(hold));

      // Drawn fresh from the width that holds, the same; from the one that enters, the widths
      // between them start narrow, which week numbers had already kept narrow below their own.
      const freshly = moved(fresh(before), fresh(after));
      if (from === 'holdPx') expect(freshly).toEqual(gutter(hold));
      else expect(freshly).toEqual([hold + (weekNumbers ? 22 : 0), hold + 27]);
    }
  });
});
