/** How the heading row shares its width between the date and the mode button (`utils/heading-fit.ts`). */
import { describe, expect, it } from 'vitest';

import { HEADING_STEPS, headingFits, headingStep } from '../src/utils/heading-fit';
import { monthHeadingText, monthHeadings } from '../src/utils/paging';

describe('the heading row', () => {
  const fits = headingFits({
    months: { long: 160, short: 90, bare: 50 },
    modes: { full: 120, brief: 70, icon: 40 },
    rest: 100,
  });

  it('gives way a step at a time: the month, the button’s suffix, the year, the word, the line', () => {
    expect(fits).toEqual([380, 310, 260, 220, 190]);
    const at = (width: number) => {
      const { month, mode, wraps } = headingStep(width, fits);
      return `${month} ${mode}${wraps ? ' wraps' : ''}`;
    };
    expect([380, 379, 310, 309, 260, 259, 220, 219, 190, 189].map(at)).toEqual([
      'long full',
      'short full',
      'short full',
      'short brief',
      'short brief',
      'bare brief',
      'bare brief',
      'bare icon',
      'bare icon',
      'bare icon wraps',
    ]);
    expect(HEADING_STEPS).toHaveLength(5);
  });

  it('names the month where its year is gone, in every language', () => {
    const december = (language: string) => monthHeadingText(monthHeadings(language, 'bare')[11]);
    expect(['en', 'de', 'ja', 'zh-cn', 'fr'].map(december)).toEqual([
      'Dec',
      'Dez.',
      '12月',
      '12月',
      'Déc.',
    ]);
    // Languages that abbreviate a month to its number write its name.
    expect(['bg', 'lt', 'sk'].map(december)).toEqual(['Декември', 'Gruodis', 'December']);
  });
});
