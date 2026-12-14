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
 * UTC; the `.dst` file beside it reads the pill under zones off UTC. The fixtures' window opens on
 * the 17th, so today is the first day unless a test opens it earlier (`TODAY_SECOND`).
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

/** A window that opens the day before, so today is its second day and keeps its dot. */
const TODAY_SECOND: Partial<Types.Config> = { start_date: '2026-06-16' };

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
    const container = renderGrid({
      ...TODAY_SECOND,
      time_grid: { start_time: '08:00', end_time: '12:00' },
    });
    // 10:00 is halfway through 08:00 to 12:00.
    expect(nowTop(container.querySelector('.grid-axis'))).toBe('50%');
    expect(nowTop(container.querySelector('.grid-now-rail'))).toBe('50%');
    expect((container.querySelector('.grid-now-line') as HTMLElement).style.top).toBe('50%');
    expect((container.querySelector('.grid-now-dot') as HTMLElement).style.top).toBe('50%');
  });

  it("draws one faint line across every day, and today's line and dot once", () => {
    const container = renderGrid({ ...TODAY_SECOND, days_to_show: 7 });
    expect(container.querySelectorAll('.grid-now-rail')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-dot')).toHaveLength(1);
    expect(container.querySelector('.grid-day-body.today .grid-now-line')).not.toBeNull();
  });

  it('keeps one line and dot across the lanes of today', () => {
    const container = renderGrid({
      ...TODAY_SECOND,
      entities: [{ entity: 'calendar.personal' }, { entity: 'calendar.work' }],
      lanes: true,
    });
    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-dot')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-now-rail')).toHaveLength(1);
  });

  it('starts a first day that is today at the pill, with no dot', () => {
    const first = renderGrid({ days_to_show: 7 });
    expect((first.querySelector('.grid-day-body.today') as HTMLElement).style.gridColumn).toBe('2');
    expect(first.querySelector('.grid-now-pill')).not.toBeNull();
    expect(first.querySelector('.grid-now-line')).not.toBeNull();
    expect(first.querySelector('.grid-now-dot')).toBeNull();
    expect(
      first.querySelector('.grid-now-line')?.classList.contains('grid-now-line-from-pill'),
    ).toBe(true);
    // Across lanes too, and in a one-day grid, which is today alone.
    const lanes = renderGrid({
      entities: [{ entity: 'calendar.personal' }, { entity: 'calendar.work' }],
      lanes: true,
    });
    expect(lanes.querySelector('.grid-now-dot')).toBeNull();
    expect(renderGrid({ days_to_show: 1 }).querySelector('.grid-now-dot')).toBeNull();
  });

  it('keeps the dot on a first day that is today where no pill is drawn', () => {
    for (const time_grid of [{ show_axis_labels: false }, { axis_width: '40px' }]) {
      const container = renderGrid({ time_grid });
      expect(container.querySelector('.grid-now-pill'), JSON.stringify(time_grid)).toBeNull();
      expect(container.querySelector('.grid-now-dot'), JSON.stringify(time_grid)).not.toBeNull();
      expect(container.querySelector('.grid-now-line-from-pill')).toBeNull();
    }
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

  it('lays the same pill-wide reading into the axis either way, so paging moves no column', () => {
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

    // The whole pill, 44px at the shipped 12px labels, since a fixed track cannot widen for it.
    const pill = (axis_width: string, time_font_size = '12px') =>
      renderGrid({ time_font_size, time_grid: { axis_width } }).querySelector('.grid-now-pill');
    expect(pill('44px')).not.toBeNull();
    expect(pill('43px')).toBeNull();
    // It scales whole with the labels' size: 66px at 18px.
    expect(pill('66px', '18px')).not.toBeNull();
    expect(pill('65px', '18px')).toBeNull();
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

describe('where the pill sits', () => {
  // Geometry only layout can measure, so this pins the stylesheet's shape. `rule` runs together
  // every rule with exactly this selector: one begins after a brace, or after the comment above it.
  const rule = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    const bodies = [
      ...Styles.cardStyles.cssText.matchAll(
        new RegExp(`(?:^|[{};/])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g'),
      ),
    ].map((match) => match[1].replace(/\s+/g, ''));
    expect(bodies.length, selector).toBeGreaterThan(0);
    return bodies.join('|');
  };

  it("ends at the first day's leading rule, where the lines begin", () => {
    // Half the gutter past the axis, as the pill's anchor and the lines both read it.
    expect(rule('.grid-container')).toContain(
      '--calendar-card-grid-pill-end:calc(0.5*var(--calendar-card-grid-gap,0px))',
    );
    // The anchor ends its track, which reaches that far past the axis (below).
    expect(rule('.grid-now-pill-anchor')).toContain('inset-inline-end:0;');
    const start = 'calc(var(--calendar-card-grid-pill-end)-var(--calendar-card-grid-gap,0px))';
    expect(rule('.grid-now-rail')).toContain(`margin-inline-start:${start}`);
    expect(rule('.grid-now-line-from-pill')).toContain(`inset-inline-start:${start}`);
  });

  it("reaches into the card's padding rather than widening the axis", () => {
    // The sizer counts the pill less its reach, the axis's 12px of padding and its end.
    expect(rule('.grid-axis-sizer .grid-now-pill-sample')).toContain(
      'margin-inline-start:calc(-1*(var(--calendar-card-grid-pill-reach)+12px+var(--calendar-card-grid-pill-end)))',
    );
    expect(rule('.grid-container')).toContain(
      '--calendar-card-grid-pill-reach:calc(var(--calendar-card-grid-inset,0px)-3px)',
    );
    // A crammed grid's scrolling area clips at the axis, so there it reaches nothing.
    expect(rule('ha-card.days-scroll .grid-container')).toContain(
      '--calendar-card-grid-pill-reach:0px',
    );
    // The events area keeps that padding unclipped, everywhere but there.
    expect(rule('.calendar-card-pro.grid-view:not(.days-scroll) .content-container')).toBe(
      'margin-inline-start:calc(-1*var(--calendar-card-grid-inset));padding-inline-start:var(--calendar-card-grid-inset);',
    );
  });

  it('lies over the axis in a track of its own, clipped both ways', () => {
    // Safari cuts a box clipping one axis alone in both once it is composited, which cut the pill
    // at the axis's start, so the pill is not inside the axis, and no rule clips the axis one way.
    const container = renderGrid();
    const pill = container.querySelector('.grid-now-pill');
    const track = container.querySelector('.grid-now-pill-track') as HTMLElement | null;
    expect(pill?.closest('.grid-axis')).toBeNull();
    expect(pill?.closest('.grid-now-pill-track')).toBe(track);
    expect(track?.parentElement).toBe(container.querySelector('.grid-container'));
    // The axis's own cell, after the axis, at the pill's height.
    expect(track?.previousElementSibling).toBe(container.querySelector('.grid-axis'));
    expect([track?.style.gridColumn, track?.style.gridRow]).toEqual(['1', '4']);
    expect(nowTop(track)).toBe(nowTop(container.querySelector('.grid-axis')));
    // As wide as the pill may reach and clipped both ways, which Safari keeps when composited, so
    // the pill stays inside a band shorter than itself instead of growing the area's scroll.
    expect(rule('.grid-now-pill-track')).toBe(
      'position:relative;margin-inline:calc(-1*var(--calendar-card-grid-pill-reach))calc(-1*var(--calendar-card-grid-pill-end));overflow:hidden;pointer-events:none;',
    );
    expect(Styles.cardStyles.cssText).not.toMatch(/\.grid-axis-pill\s*\{/);
    expect(Styles.cardStyles.cssText).not.toContain('@supports not (overflow-y: clip)');
    // A crammed grid's pinned axis takes its track with it, drawn over it.
    expect(rule('ha-card.days-scroll .grid-container > .grid-now-pill-track')).toBe(
      'position:sticky;inset-inline-start:0;z-index:4;',
    );
  });

  it("places it in the axis's font, and draws it in the time's", () => {
    // The gutter and the padding may be written in em, which must be the grid's, not the time's.
    // Line height too, which a time size such as 1lh is measured against.
    expect(rule('.grid-axis-sizer .grid-now-pill-sample')).toContain(
      'font-size:inherit;line-height:inherit;',
    );
    expect(rule('.grid-now-pill-anchor')).not.toContain('font-size');
    const pill = rule('.grid-now-pill, .grid-now-pill-sample > span');
    expect(pill).toContain('font-size:var(--calendar-card-font-size-time);');
    expect(pill).toContain('font-weight:700;');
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
    // The pill is a label's line and a quarter tall, at the label's own size: 0.63em either side.
    expect(compact).toContain('clamp(0.63em,var(--calendar-card-grid-now-top),calc(100%-0.63em))');
    expect(compact).toContain('(1.03em-max(');
    expect(compact).toContain(
      'max(var(--calendar-card-grid-label-off),-1*var(--calendar-card-grid-label-off))',
    );
    // A step, not a slide: scaled far enough that a label at the cutoff never stops partway.
    expect(compact).toContain('*100000),100%)');
  });
});
