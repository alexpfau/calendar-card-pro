/** How the heading row shares its width between the date and the mode button (`utils/heading-fit.ts`). */
import { describe, expect, it } from 'vitest';

import {
  DAY_STEPS,
  HEADING_STEPS,
  besideTitle,
  dayMode,
  fitsNaming,
  headingFits,
  headingStep,
  openedStep,
  probeWidth,
  titleStep,
} from '../src/utils/heading-fit';
import { dayHeadings, monthHeadingText, monthHeadings } from '../src/utils/paging';

describe('the title shared by Month and Day', () => {
  const at = (width: number) =>
    titleStep(width, { long: 135, short: 84 }, { full: 112, brief: 65, icon: 36 }, 80);

  it('shortens the month and then the mode without dropping the year', () => {
    expect([327, 326, 275, 228, 199].map(at)).toEqual([
      { month: 'long', mode: 'full', budget: 135 },
      { month: 'short', mode: 'full', budget: 134 },
      { month: 'short', mode: 'brief', budget: 130 },
      { month: 'short', mode: 'icon', budget: 112 },
      { month: 'short', mode: 'icon', budget: 83 },
    ]);
  });

  it('lets the way back shorten and wrap without taking pixels from the title', () => {
    const long = { lined: 108, words: 100, arrow: 36 };
    const short = { lined: 76, words: 68, arrow: 36 };
    const at = (line: number) => (spare: number) => {
      const { over, ...form } = besideTitle(spare, long, line, short);
      return [...Object.entries(form).flatMap(([name, is]) => (is ? name : [])), over].join(' ');
    };
    expect([138, 106, 75, 57, 56, 36, 35].map(at(21))).toEqual([
      '30',
      'short 30',
      'brief 18',
      'brief 0',
      'brief unlined 20',
      'brief unlined 0',
      'brief wraps 0',
    ]);
    // Where it has no line there is none to give up.
    expect([75, 36, 35].map(at(0))).toEqual(['brief 39', 'brief 0', 'brief wraps 0']);
  });

  it('shortens an opened day’s mode button for the way back, and to its pictogram for the month alone', () => {
    const modes = { full: 110, brief: 70, icon: 36 };
    const at = (planned: 'full' | 'brief' | 'icon') => (room: number) =>
      dayMode(planned, (mode) => room - modes[mode], 44);
    expect([154, 153, 114].map(at('full'))).toEqual(['full', 'brief', 'brief']);
    // Without room for both it keeps its words, for as long as the month is whole beside them.
    expect([113, 110, 109, 70, 69, 0].map(at('full'))).toEqual([
      'full',
      'full',
      'brief',
      'brief',
      'icon',
      'icon',
    ]);
    // Never more than the title is planned with.
    expect([154, 69].map(at('brief'))).toEqual(['brief', 'icon']);
    expect(at('icon')(154)).toBe('icon');
  });
});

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

  it('has a day give up its year before the mode button gives up anything', () => {
    const day = headingFits({
      months: { long: 200, short: 130, bare: 80 },
      modes: { full: 120, brief: 70, icon: 40 },
      rest: 100,
      tight: 15,
      steps: DAY_STEPS,
    });
    const at = (width: number) => {
      const { month, mode } = headingStep(width, day, DAY_STEPS);
      return `${month} ${mode}`;
    };
    expect([420, 419, 350, 349, 300, 299, 250, 249].map(at)).toEqual([
      'long full',
      'short full',
      'short full',
      'bare full',
      'bare full',
      'bare brief',
      'bare brief',
      'bare icon',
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

describe('the row of an opened month', () => {
  const row = {
    months: { long: 200, short: 120, bare: 60 },
    modes: { full: 70, brief: 70, icon: 70 },
    rest: 100,
    nav: 80,
    facts: 0,
    chips: 0,
    tight: 20,
  };
  const back = { lined: 110, words: 90, arrow: 44 };
  const at = (width: number, over = {}) => {
    const step = openedStep(width, { ...row, ...over }, back, false, true);
    const flags = (['alone', 'brief', 'tight', 'wraps'] as const).filter((each) => step[each]);
    return [step.month, ...flags].join(' ');
  };

  it('keeps its year until the way back is an arrow, and stands over it last', () => {
    const widths = [480, 479, 400, 399, 310, 309, 290, 289, 264, 263, 244, 243, 184, 183];
    expect(widths.map((width) => at(width))).toEqual([
      'long',
      'short',
      'short',
      'short alone',
      'short alone',
      'short alone tight',
      'short alone tight',
      'short alone brief',
      'short alone brief',
      'short alone brief tight',
      'short alone brief tight',
      'bare alone brief tight',
      'bare alone brief tight',
      'short alone brief wraps',
    ]);
  });

  it('is short before the filter’s chips or what a day says beside it give way', () => {
    expect([680, 679, 400].map((width) => at(width, { chips: 200 }))).toEqual([
      'long',
      'short',
      'short',
    ]);
    expect([770, 769].map((width) => at(width, { chips: 200, facts: 90 }))).toEqual([
      'long',
      'short',
    ]);
    // What all of them have to share out, whichever is drawn.
    const over = (width: number) => openedStep(width, row, back, false, true).over;
    expect([500, 400, 390].map(over)).toEqual([100, 0, -10]);
  });
});

describe('the row of an opened day', () => {
  it('keeps two lines for its date under the width the widest needs, and a month never does', () => {
    const months = { long: 260, short: 180, bare: 160 };
    const row = {
      months,
      modes: { full: 70, brief: 70, icon: 70 },
      rest: 100,
      nav: 80,
      facts: 0,
      chips: 0,
      tight: 20,
    };
    const back = { lined: 110, words: 90, arrow: 44 };
    // The controls stand under it from 283 down, and the line it has to itself is as wide as the row
    // less the 20 at its sides.
    const lines = (width: number, day: boolean) => {
      const { wraps, doubled } = openedStep(width, row, back, day, false);
      return `${wraps ? 'under' : 'beside'} ${doubled ? 2 : 1}`;
    };
    expect([284, 283, 180, 179].map((width) => lines(width, true))).toEqual([
      'beside 1',
      'under 1',
      'under 1',
      'under 2',
    ]);
    expect([199, 170].map((width) => lines(width, false))).toEqual(['under 1', 'under 1']);
  });
});

describe('the widest day there can be', () => {
  it('adds the widest weekday to the widest month, which no measured day has together', () => {
    const set = document.createElement('div');
    const width = new Map<Element, number>();
    for (const words of dayHeadings('en', 'short', new Date(2026, 0, 1)).map(monthHeadingText)) {
      const span = set.appendChild(document.createElement('span'));
      span.textContent = words;
      width.set(span, 100 + (words.startsWith('Wed') ? 7 : 0) + (words.includes('May') ? 6 : 0));
    }
    width.set(set, 107 + 36);
    const read = (part: Element) => width.get(part)!;
    expect([...set.children].some((each) => read(each) === 113)).toBe(false);
    expect(probeWidth(set, read, true)).toBe(113 + 36);
    expect(probeWidth(set, read, false)).toBe(107 + 36);
  });
});
