/**
 * Where a date at the top of its day stands (backlog item 1021): level with its first event's title,
 * by a box over it that List, its lanes and Column List share. How level it is was measured in Chromium
 * and WebKit, with sizes in pixels, percentages, keywords and variables, since only a browser says it.
 */

import { nothing } from 'lit';
import { render } from 'lit/html.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { renderDateLevel } from '../src/rendering/date-level';
import { renderMainCardStructure } from '../src/rendering/render';
import { cardStyles, generateCustomPropertiesObject } from '../src/rendering/styles';

const NOW = new Date(2026, 5, 17, 10);
const day = (date: number) => new Date(2026, 5, date).getTime();

function box(options: Partial<Types.Config>, timestamp = day(18), scale = 1): HTMLElement | null {
  const host = document.createElement('div');
  render(
    renderDateLevel({ ...DEFAULT_CONFIG, ...options } as Types.Config, timestamp, scale),
    host,
  );
  return host.querySelector('.date-level');
}

const rules = (of: string) =>
  Object.fromEntries(
    declarations(cardStyles.cssText)
      .filter(({ selectors }) => selectors.includes(of))
      .map(({ property, value }) => [property, value.replace(/\s+/g, ' ')]),
  );

const top = { date_vertical_alignment: 'top' } as const;
const mode = (of: string) => ({ list: { mode: of } }) as Partial<Types.Config>;

afterEach(() => vi.useRealTimers());

describe('a date at the top of its day', () => {
  it('has its room over it where List stands it there, and always in Column List', () => {
    expect(box(top)).not.toBeNull();
    expect(box(mode('column_list'))).not.toBeNull();
    expect(box({})).toBeNull();
    expect(box({ date_vertical_alignment: 'bottom' })).toBeNull();
    // A Summary's row brings its number and its first line level instead.
    expect(box({ ...top, ...mode('summary') })).toBeNull();
  });

  it('goes by the weekday as large as that day draws it', () => {
    vi.useFakeTimers({ now: NOW });
    const size = (timestamp: number) =>
      box(
        { ...top, weekday_font_size: '14px', today_date_scale: 1.5, past_date_scale: 0.5 },
        timestamp,
      )!.style.getPropertyValue('--date-level-weekday');
    expect([size(day(16)), size(day(17)), size(day(18))]).toEqual(['7px', '21px', '']);
  });

  it('goes by the title of the row that begins the day, at its calendar’s own scale', () => {
    const size = (scale: number) =>
      box({ ...top, event_font_size: '14px' }, day(18), scale)!.getAttribute('style');
    expect([size(1), size(2)]).toEqual([null, expect.stringMatching(/--date-level-event: ?28px/)]);
  });

  it('reads each font size as one, in a box of its own, so any size a font can have holds', () => {
    const [event, weekday] = [rules('.date-level::before'), rules('.date-level::after')];
    expect(event['font-size']).toBe(
      'var(--date-level-event, var(--calendar-card-font-size-event))',
    );
    expect(event['height']).toBe('calc(0.7 * var(--calendar-card-text-em, 1em))');
    // The event's room in the cell's own font and against its width, as the event's is.
    expect(rules('.dates-on-top td.date-column')['padding-top']).toBe(
      'var(--calendar-card-event-spacing)',
    );
    expect(rules('td > .date-level')['margin-top']).toBe(
      'calc(-1 * var(--calendar-card-event-spacing))',
    );
    expect(rules('.date-level > div')['padding-top']).toBe('var(--calendar-card-event-spacing)');
    expect(weekday['font-size']).toBe(
      'var(--date-level-weekday, var(--calendar-card-font-size-weekday))',
    );
    expect(weekday['margin-top']).toBe('calc(-0.5 * var(--calendar-card-text-em, 1em))');
    // Counted by Column List before its columns are drawn, and out of the way until then.
    expect(rules('.date-level')).toMatchObject({ position: 'absolute', 'min-height': '1px' });
    expect(rules(':is(.dates-on-top, .beside) .date-level')).toEqual({ position: 'relative' });
  });

  it('has its events start there too, and only there', () => {
    const cells = declarations(cardStyles.cssText).filter(
      ({ selectors, property }) =>
        property === 'vertical-align' && selectors.some((each) => /\btd\b/.test(each)),
    );
    expect(cells.map(({ selectors, value }) => [selectors.join(), value])).toEqual([
      [':is(.dates-on-top, .beside) td:not(.date-column)', 'top'],
      ['.beside .day-table td.date-column', 'top'],
      ['.dates-on-top .summary-day td', 'baseline'],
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
