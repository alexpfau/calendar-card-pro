/** How the heading row shares its width between the date and the mode button (`utils/heading-fit.ts`). */
import { describe, expect, it } from 'vitest';

import { HEADING_STEPS, fitsNaming, headingFits, headingStep } from '../src/utils/heading-fit';
import { monthHeadingText, monthHeadings } from '../src/utils/paging';

describe('the heading row', () => {
  const fits = headingFits({
    months: { long: 160, short: 90, bare: 50 },
    modes: { full: 120, brief: 70, icon: 40 },
    rest: 100,
    tight: 15,
  });

  it('gives way a step at a time: the month, the button’s suffix, the word, the year, the line', () => {
    expect(fits).toEqual([380, 310, 260, 215, 175]);
    const at = (width: number) => {
      const { month, mode, wraps } = headingStep(width, fits);
      return `${month} ${mode}${wraps ? ' wraps' : ''}`;
    };
    expect([380, 379, 310, 309, 260, 259, 215, 214, 175, 174].map(at)).toEqual([
      'long full',
      'short full',
      'short full',
      'short brief',
      'short brief',
      'short icon',
      'short icon',
      'bare icon',
      'bare icon',
      'bare icon wraps',
    ]);
    expect(HEADING_STEPS).toHaveLength(5);
  });

  it('leaves the year out only from a month too wide for it, and gives no other step a narrower one', () => {
    const at = (width: number, spare: number) => {
      const { month, mode } = headingStep(width, fitsNaming(fits, spare));
      return `${month} ${mode}`;
    };
    // The year's widest month needs 215; one 10px narrower keeps its year down to 205.
    expect([214, 205, 204].map((width) => at(width, 10))).toEqual([
      'short icon',
      'short icon',
      'bare icon',
    ]);
    expect(at(214, 0)).toBe('bare icon');
    // The button's form is the widest month's to say, so paging never changes it.
    expect([379, 309, 259].map((width) => at(width, 10))).toEqual([
      'short full',
      'short brief',
      'short icon',
    ]);
  });

  it('names the month where its year is gone, in every language', () => {
    const december = (language: string) => monthHeadingText(monthHeadings(language, 'bare')[11]);
    expect(['en', 'de', 'ja', 'zh-cn', 'fr'].map(december)).toEqual([
      'Dec',
      'Dez',
      '12月',
      '12月',
      'Déc',
    ]);
    // Languages that count the month in their short form write its name.
    expect(['bg', 'lt', 'sk'].map(december)).toEqual(['Дек', 'Grd', 'Dec']);
  });
});
