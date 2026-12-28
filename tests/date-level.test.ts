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
import { DATE_LEVEL } from '../src/rendering/date-level';
import { renderMainCardStructure } from '../src/rendering/render';
import { cardStyles, generateCustomPropertiesObject } from '../src/rendering/styles';

const collapse = (css: string) => css.replace(/\s+/g, '');
const level = collapse(DATE_LEVEL.cssText);

/** The sum worked out for sizes in pixels. */
function pixels(spacing: number, event: number, weekday: number): number {
  const sum = level
    .replace('var(--calendar-card-event-spacing)', String(spacing))
    .replace('var(--calendar-card-font-size-event)', String(event))
    .replace('var(--calendar-card-font-size-weekday)', String(weekday));
  const [, least, terms] = /^max\((\d+)px,calc\(([\d.+*-]+)\)\)$/.exec(sum)!;
  const total = terms.split(/(?=[+-])/).reduce((all, term) => {
    const [one, other = '1'] = term.split('*');
    return all + Number(one) * Number(other);
  }, 0);
  return Math.max(Number(least), total);
}

describe('a date at the top of its day', () => {
  it('is as far down as the title beside it, whatever the size of either', () => {
    expect(pixels(4, 14, 14)).toBeCloseTo(6.8);
    // A larger weekday starts higher and a smaller one lower, with one middle.
    expect(pixels(4, 14, 20)).toBeCloseTo(3.8);
    expect(pixels(4, 14, 10)).toBeCloseTo(8.8);
    expect(pixels(4, 20, 14)).toBeCloseTo(11);
    expect(pixels(10, 14, 14)).toBeCloseTo(12.8);
    expect(pixels(0, 12, 40)).toBe(1);
  });

  it('is so in List, in its lanes and in Column List', () => {
    const levels = declarations(cardStyles.cssText)
      .filter(({ value }) => collapse(value).includes(level))
      .map(({ selectors, property, value }) => [
        selectors.join(),
        property,
        collapse(value).replace(level, 'LEVEL'),
      ]);
    expect(levels).toEqual([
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
