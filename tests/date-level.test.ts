/**
 * Where a date at the top of its day stands (backlog item 1021): level with its first event's title,
 * by one sum that List, its lanes and Column List share. How level it is was measured in Chromium and
 * WebKit, to within a pixel at every size below.
 */

import { nothing } from 'lit';
import { render } from 'lit/html.js';
import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { DATE_LEVEL, dateLevels } from '../src/rendering/date-level';
import { renderMainCardStructure } from '../src/rendering/render';
import { cardStyles, generateCustomPropertiesObject } from '../src/rendering/styles';

const collapse = (css: string) => css.replace(/\s+/g, '');
const level = collapse(DATE_LEVEL.cssText);

const levels = (options: Partial<Types.Config>) =>
  dateLevels({ ...DEFAULT_CONFIG, date_vertical_alignment: 'top', ...options } as Types.Config);

/** A level worked out, for sizes in pixels. */
function pixels(options: Partial<Types.Config>, property = '--calendar-card-date-level'): number {
  const sum = levels(options)
    [property].replace(/var\(--calendar-card-text-zoom, 1\)/g, '1')
    .replace(/px/g, '')
    .replace(/max/g, 'Math.max');
  return new Function(`return ${sum}`)() as number;
}

describe('a date at the top of its day', () => {
  it('is as far down as the title beside it, whatever the size of either', () => {
    const at = (event_spacing: string, event_font_size: string, weekday_font_size: string) =>
      pixels({ event_spacing, event_font_size, weekday_font_size });
    expect(at('4px', '14px', '14px')).toBeCloseTo(6.8);
    // A larger weekday starts higher and a smaller one lower, with one middle.
    expect(at('4px', '14px', '20px')).toBeCloseTo(3.8);
    expect(at('4px', '14px', '10px')).toBeCloseTo(8.8);
    expect(at('4px', '20px', '14px')).toBeCloseTo(11);
    expect(at('10px', '14px', '14px')).toBeCloseTo(12.8);
    expect(at('0px', '12px', '40px')).toBe(1);
  });

  it('is a length for a font size that is none', () => {
    const level = levels({
      event_spacing: '0',
      event_font_size: '150%',
      weekday_font_size: 'large',
    })['--calendar-card-date-level'];
    expect(level).toMatch(/^max\(1px, 0px \+ \(1\.05em - 9\.6px\) \* /);
  });

  it('has its number in the middle of the first line in a Summary', () => {
    const at = (day_font_size: string, event_font_size = '14px') =>
      pixels(
        { list: { mode: 'summary' }, day_font_size, event_font_size } as Partial<Types.Config>,
        '--calendar-card-summary-date-level',
      );
    // A line is 26px high at least, and as high as its larger text needs.
    expect(at('26px')).toBe(4);
    expect(at('30px')).toBe(2);
    expect(at('60px')).toBe(1);
    expect(at('30px', '20px')).toBe(4);
  });

  it('is written only where a date stands at the top', () => {
    const list = (mode: string) => ({ list: { mode } }) as Partial<Types.Config>;
    const middle = { date_vertical_alignment: 'middle' } as const;
    expect(levels(middle)).toEqual({});
    expect(levels({ ...middle, ...list('summary') })).toEqual({});
    expect(Object.keys(levels({ ...middle, ...list('column_list') }))).toEqual([
      '--calendar-card-date-level',
    ]);
  });

  it('is so in List, in its lanes and in Column List', () => {
    const rules = declarations(cardStyles.cssText)
      .filter(({ value }) => collapse(value).includes(level))
      .map(({ selectors, property, value }) => [
        selectors.join(),
        property,
        collapse(value).replace(level, 'LEVEL'),
      ]);
    expect(rules).toEqual([
      ['.dates-on-top .date-column', 'padding-top', 'LEVEL'],
      ['.beside .day-table td.date-column', 'padding-block', 'LEVEL0'],
      [
        '.dates-on-top .lane-matrix > :is(.lane-heads, .lane-week-number) + .lane-day > .date-column',
        'padding-top',
        'calc(var(--calendar-card-day-spacing)+LEVEL)',
      ],
    ]);
  });

  it.each([
    ['top', 'list', true],
    ['middle', 'list', false],
    ['bottom', 'list', false],
    ['top', 'column', false],
  ] as const)('is asked for by %s in %s: %s', (alignment, view, on) => {
    const config = { ...DEFAULT_CONFIG, date_vertical_alignment: alignment } as Types.Config;
    const host = document.createElement('div');
    render(
      renderMainCardStructure(
        generateCustomPropertiesObject(config),
        undefined,
        nothing as never,
        {} as Parameters<typeof renderMainCardStructure>[3],
        false,
        false,
        view,
      ),
      host,
    );
    expect(host.querySelector('ha-card')!.classList.contains('dates-on-top')).toBe(on);
  });
});
