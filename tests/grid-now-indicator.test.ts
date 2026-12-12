import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENTS, FROZEN_NOW, buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Grid from '../src/rendering/grid';
import * as Styles from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';

/**
 * Grid's now indicator: a pill with the time on the axis, a faint line across every day, and
 * today's line and dot. FROZEN_NOW is 10:00 UTC on Wednesday the 17th, and this file runs under
 * UTC; the `.dst` file beside it reads the pill under zones off UTC.
 */

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

function renderGrid(overrides: Partial<Types.Config> = {}, now = FROZEN_NOW): HTMLElement {
  const config = buildConfig({ view: 'grid', days_to_show: 3, ...overrides });
  const effective = ViewConfig.resolveEffectiveConfig(config, 'grid');
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'grid');
  const container = document.createElement('div');
  litRender(
    Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, new Date(now)),
    container,
  );
  return container;
}

const pillText = (container: HTMLElement) =>
  container
    .querySelector('.grid-now-pill')
    ?.textContent?.trim()
    .replace(/[\u2066-\u2069]/g, '');
const nowTop = (element: Element | null) =>
  (element as HTMLElement | null)?.style.getPropertyValue('--calendar-card-grid-now-top');

describe('the pill', () => {
  it('reads the time in 24-hour form, and draws over the axis', () => {
    const container = renderGrid({ time_24h: true });
    expect(pillText(container)).toBe('10:00');
    expect(container.querySelector('.grid-axis')?.classList.contains('grid-axis-pill')).toBe(true);
    expect(container.querySelector('.grid-now-pill')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('reads a 12-hour time without its day period, which the hour labels carry', () => {
    expect(pillText(renderGrid({ time_24h: false }))).toBe('10:00');
    expect(pillText(renderGrid({ time_24h: false }, new Date('2026-06-17T14:50:00Z')))).toBe(
      '2:50',
    );
    expect(pillText(renderGrid({ time_24h: false }, new Date('2026-06-17T12:05:00Z')))).toBe(
      '12:05',
    );
  });

  it('pads the hour where the card pads its times', () => {
    const at = new Date('2026-06-17T09:05:00Z');
    expect(pillText(renderGrid({ time_24h: true }, at))).toBe('9:05');
    expect(pillText(renderGrid({ time_24h: true, time_two_digit_hours: true }, at))).toBe('09:05');
  });

  it('shows the minute, not the second: the render a state change causes rewrites nothing', () => {
    const at = (iso: string) =>
      renderGrid({}, new Date(iso)).querySelector('.grid-now-pill')?.outerHTML;
    expect(at('2026-06-17T10:00:01Z')).toBe(at('2026-06-17T10:00:59Z'));
  });
});

describe('where the parts are', () => {
  it("puts the pill, the faint line and today's line at one height", () => {
    const container = renderGrid({ time_grid: { start_time: '08:00', end_time: '12:00' } });
    // 10:00 is halfway through 08:00 to 12:00.
    expect(nowTop(container.querySelector('.grid-axis'))).toBe('50%');
    expect(nowTop(container.querySelector('.grid-now-rail'))).toBe('50%');
    expect((container.querySelector('.grid-now-line') as HTMLElement).style.top).toBe('50%');
    expect((container.querySelector('.grid-now-dot') as HTMLElement).style.top).toBe('50%');
  });

  it("draws one faint line across every day, and today's line and dot once", () => {
    const container = renderGrid({ days_to_show: 7 });
    expect(container.querySelectorAll('.grid-now-rail')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-dot')).toHaveLength(1);
    expect(container.querySelector('.grid-day-body.today .grid-now-line')).not.toBeNull();
  });

  it('keeps one line and dot across the lanes of today', () => {
    const container = renderGrid({
      entities: [{ entity: 'calendar.personal' }, { entity: 'calendar.work' }],
      lanes: true,
    });
    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-dot')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-rail')).toHaveLength(1);
  });

  it("ends the last day's line at its edge, where no day rule follows to cover", () => {
    const end = (days_to_show: number) =>
      (
        renderGrid({ days_to_show }).querySelector('.grid-now-line') as HTMLElement
      ).style.getPropertyValue('--calendar-card-grid-now-end');
    expect(end(1)).toBe('0px');
    expect(end(3)).toBe('');
  });
});

describe('a window without today', () => {
  it('draws nothing, and gives the axis back every label', () => {
    const container = renderGrid({ start_date: '2026-06-22' });
    for (const part of ['.grid-now-pill', '.grid-now-rail', '.grid-now-line', '.grid-now-dot']) {
      expect(container.querySelector(part), part).toBeNull();
    }
    expect(container.querySelector('.grid-axis')?.classList.contains('grid-axis-pill')).toBe(false);
  });

  it('keeps the axis as wide as it is with the pill, so paging moves no column', () => {
    for (const start_date of ['2026-06-22', undefined]) {
      const container = renderGrid(start_date ? { start_date } : {});
      expect(
        container.querySelector('.grid-axis-sizer .grid-now-pill-sample')?.textContent,
        start_date ?? 'today',
      ).toBe('22:58');
    }
  });

  it('draws nothing outside the hours shown either', () => {
    const container = renderGrid({ time_grid: { start_time: '12:00', end_time: '18:00' } });
    expect(container.querySelector('.grid-now-pill')).toBeNull();
    expect(container.querySelector('.grid-now-rail')).toBeNull();
  });
});

describe('the axis it needs', () => {
  it('draws no pill in a pixel axis too narrow for it, and keeps the lines', () => {
    const narrow = renderGrid({ time_grid: { axis_width: '40px' } });
    expect(narrow.querySelector('.grid-now-pill')).toBeNull();
    expect(narrow.querySelector('.grid-now-pill-sample')).toBeNull();
    expect(narrow.querySelector('.grid-axis')?.classList.contains('grid-axis-pill')).toBe(false);
    expect(narrow.querySelector('.grid-now-rail')).not.toBeNull();
    expect(narrow.querySelector('.grid-now-line')).not.toBeNull();

    expect(
      renderGrid({ time_grid: { axis_width: '66px' } }).querySelector('.grid-now-pill'),
    ).not.toBeNull();
    expect(
      renderGrid({ time_grid: { axis_width: '65px' } }).querySelector('.grid-now-pill'),
    ).toBeNull();
  });

  it('draws no pill in a pixel axis when the label size only layout can resolve', () => {
    const pill = (time_font_size: string) =>
      renderGrid({ time_font_size, time_grid: { axis_width: '200px' } }).querySelector(
        '.grid-now-pill',
      );
    expect(pill('12px')).not.toBeNull();
    expect(pill('1.5rem')).toBeNull();
    // A content-sized axis is measured by the browser, so any size draws the pill.
    expect(renderGrid({ time_font_size: '1.5rem' }).querySelector('.grid-now-pill')).not.toBeNull();
  });

  it('keeps the lines without axis labels, where there is no axis to hold the pill', () => {
    const container = renderGrid({ time_grid: { show_axis_labels: false } });
    expect(container.querySelector('.grid-axis')).toBeNull();
    expect(container.querySelector('.grid-now-rail')).not.toBeNull();
    expect(container.querySelector('.grid-now-line')).not.toBeNull();
  });

  it('draws none of it with the now line off, nor sizes the axis for it', () => {
    const container = renderGrid({ time_grid: { show_now_line: false } });
    for (const part of ['.grid-now-pill', '.grid-now-pill-sample', '.grid-now-rail']) {
      expect(container.querySelector(part), part).toBeNull();
    }
  });
});

describe('the hour label under the pill', () => {
  // The rule is CSS, since only layout knows an hour's height under a fixed card height, so this
  // pins its shape: the label's center against the pill's, both clamped as they are placed, and a
  // whole axis down where they are closer than the pill's half height and a label's ink.
  it("moves a label the pill covers out of the axis, measured in the label's own em", () => {
    const rule = Styles.cardStyles.cssText.match(
      /\.grid-axis-pill \.grid-axis-label\s*\{([^}]*)\}/,
    )?.[1];
    expect(rule).toBeDefined();
    const compact = rule!.replace(/\s+/g, '');
    expect(compact).toContain(
      '--calendar-card-grid-label-at:clamp(0px,calc(var(--calendar-card-grid-axis-label-top)-0.5em),calc(100%-1em))',
    );
    expect(compact).toContain('clamp(0.71em,var(--calendar-card-grid-now-top),calc(100%-0.71em))');
    expect(compact).toContain(
      'max(var(--calendar-card-grid-label-off),-1*var(--calendar-card-grid-label-off))',
    );
    // A step, not a slide: scaled far enough that a label at the cutoff never stops partway.
    expect(compact).toContain('*100000),100%)');
  });
});
