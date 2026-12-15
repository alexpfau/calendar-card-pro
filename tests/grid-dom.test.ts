import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENTS, FROZEN_NOW, WEATHER, buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { GRID_DETAIL_ROWS } from '../src/calendar-card-pro';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import * as Grid from '../src/rendering/grid';
import { cardStyles } from '../src/rendering/styles';
import * as Dates from '../src/utils/dates';
import * as EventUtils from '../src/utils/events';
import * as GridUtils from '../src/utils/grid';

/**
 * An axis label's wording. A 12-hour label is drawn inside invisible bidi isolates, so a
 * right-to-left card reads "9 AM" and not "AM 9"; that is pinned on its own ("isolates each
 * 12-hour axis label"), and the tests that read wording leave the marks out.
 */
function axisText(element: Element): string | undefined {
  return element.textContent
    ?.trim()
    .replace(/[\u2068\u2069]/g, '')
    .replace(/\u00a0/g, ' ');
}

/**
 * The grid view's DOM.
 *
 * Property tests, not a snapshot, for the same reason `column-dom.test.ts` gives: there
 * is no prior output for a new view to be equal to, so a snapshot would assert only
 * that today's markup equals today's markup.
 *
 * The properties pinned here are the ones the three issues in `epic:time-grid` actually
 * asked for — a block sized by its duration (#206), events on an hour axis at their real
 * start time (#300), and a now line on today (#325) — plus the structural claim that
 * makes the layout hold together: every row resolves against **one** column template, so
 * the axis measures the columns it is drawn beside.
 *
 * The clock is frozen because today/weekend classification and the now line all read it.
 */

/** Local dates, so a fixture means the same wall-clock time in every zone. */
function timed(
  day: number,
  from: string,
  to: string,
  summary: string,
  entity = 'calendar.personal',
): Types.CalendarEventData {
  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(2026, 5, day, h, m).toISOString();
  };

  return {
    start: { dateTime: at(from) },
    end: { dateTime: at(to) },
    summary,
    _entityId: entity,
  };
}

function timedRange(
  startDay: number,
  from: string,
  endDay: number,
  to: string,
  summary: string,
  entity = 'calendar.personal',
): Types.CalendarEventData {
  const at = (day: number, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(2026, 5, day, h, m).toISOString();
  };

  return {
    start: { dateTime: at(startDay, from) },
    end: { dateTime: at(endDay, to) },
    summary,
    _entityId: entity,
  };
}

function allDay(from: string, to: string, summary: string): Types.CalendarEventData {
  return { start: { date: from }, end: { date: to }, summary, _entityId: 'calendar.personal' };
}

function renderGrid(
  events: Types.CalendarEventData[],
  config: Types.Config = buildConfig({ view: 'grid', days_to_show: 3 }),
  hass: Types.Hass | null = null,
  weatherForecasts: Types.WeatherForecasts | undefined = undefined,
  overflowStripPct?: number,
  fillsCard = false,
  scrollDays = false,
): HTMLElement {
  // Both of these mirror what the card host does, and skipping either renders something
  // the card never would. `groupEventsByDay` resolves per-view overrides, so grouping
  // another way produces days the grid would not have. And the renderer is handed the
  // *effective* config: without `resolveEffectiveConfig` the grid's divergent defaults —
  // `event_background_opacity` above all — never arrive, and every block renders
  // untinted while the card shows them tinted.
  const effective = ViewConfig.resolveEffectiveConfig(config, 'grid');
  const language = config.language ?? 'en';
  const days = EventUtils.groupEventsByDay(events, config, false, 'en', 'grid');
  const container = document.createElement('div');
  litRender(
    Grid.renderGridGroupedEvents(
      days,
      effective,
      language,
      weatherForecasts,
      hass,
      FROZEN_NOW,
      undefined,
      overflowStripPct,
      false,
      undefined,
      false,
      fillsCard,
      [],
      undefined,
      scrollDays ? ViewConfig.resolveMinDayWidth(config, 'grid') : 0,
    ),
    container,
  );
  return container;
}

/**
 * Column view's own render, for the one assertion that is about the two views diverging.
 *
 * `day_header_separator_*` draws a per-day rule inside a column header and the spanning
 * date-to-band rule in grid, so "grid does not draw the leaf's rule" is only meaningful
 * beside the view that still does.
 */
function renderColumn(events: Types.CalendarEventData[], config: Types.Config): HTMLElement {
  const effective = ViewConfig.resolveEffectiveConfig(config, 'column');
  const days = EventUtils.groupEventsByDay(events, config, false, 'en', 'column');
  const container = document.createElement('div');
  litRender(Column.renderColumnGroupedEvents(days, effective, 'en', undefined, null), container);
  return container;
}

function renderGridDays(
  days: Types.EventsByDay[],
  config: Types.Config = buildConfig({ view: 'grid', days_to_show: days.length }),
): HTMLElement {
  const effective = ViewConfig.resolveEffectiveConfig(config, 'grid');
  const first = new Date(days[0].timestamp);
  const end = Dates.addDays(new Date(days[days.length - 1].timestamp), 1);
  const occurrences = days.flatMap((day) =>
    day.events.flatMap((event) => GridUtils.splitGridEventByDay(event, first, end)),
  );
  const prepared = days.map((day) => ({
    ...day,
    events: occurrences.filter((event) => {
      const start = event.start.dateTime
        ? new Date(event.start.dateTime)
        : new Date(`${event.start.date}T00:00:00`);
      return (
        Dates.startOfDay(start).getTime() === Dates.startOfDay(new Date(day.timestamp)).getTime()
      );
    }),
  }));
  const container = document.createElement('div');
  litRender(
    Grid.renderGridGroupedEvents(prepared, effective, 'en', undefined, null, FROZEN_NOW),
    container,
  );
  return container;
}

function gridDay(day: number, events: Types.CalendarEventData[] = []): Types.EventsByDay {
  const date = new Date(2026, 5, day);

  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
    day,
    month: date.toLocaleDateString('en-US', { month: 'long' }),
    timestamp: date.getTime(),
    events,
    weekNumber: null,
    monthNumber: date.getMonth(),
  };
}

/**
 * The placement percentages a block was given, as numbers.
 *
 * A block's `top` and `height` are composed in the stylesheet now, from two custom
 * properties the renderer writes plus the clearance gap — so the declaration a browser
 * resolves is not on the element and reading `style.top` here returns `''`. These are the
 * numbers `computeEventPlacement` produced; `blockClearance` below asserts the other half.
 */
function geometry(element: Element): { top: number; height: number } {
  const style = (element as HTMLElement).style;
  const percentage = (property: string) => {
    const value = style.getPropertyValue(property);
    expect(value, `expected ${property} to be set`).not.toBe('');
    return Number.parseFloat(value);
  };

  return {
    top: percentage('--calendar-card-grid-block-top'),
    height: percentage('--calendar-card-grid-block-height'),
  };
}

/**
 * What a block overrode the per-edge clearance with, or `'inherit'` where it left the
 * stylesheet's default standing.
 *
 * The default IS the clearance, so an edge the event owns is the one that says nothing.
 * Reported rather than asserted here so a caller states which edges it expects.
 */
function blockClearance(element: Element): { above: string; below: string } {
  const style = (element as HTMLElement).style;
  const edge = (property: string) => style.getPropertyValue(property) || 'inherit';

  return {
    above: edge('--calendar-card-grid-block-gap-above'),
    below: edge('--calendar-card-grid-block-gap-below'),
  };
}

function requireElement<T extends Element = Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector(selector);
  expect(element, `expected to find ${selector}`).not.toBeNull();
  return element as T;
}

/** True when the week-number cell is present but hidden. */
function isHidden(cell: Element): boolean {
  return (cell.getAttribute('style') ?? '').replace(/\s/g, '').includes('visibility:hidden');
}

/** One entry per grid day column: the rendered week number, or null when the cell is hidden. */
function visibleWeekNumbers(container: ParentNode): Array<string | null> {
  return Array.from(container.querySelectorAll('.column-week-number')).map((cell) =>
    isHidden(cell) ? null : (cell.textContent?.trim() ?? ''),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the grid shares one column template', () => {
  // The structural claim. Every row placed against the same template is what keeps the
  // axis aligned with the columns; laying the rows out independently is the classic way
  // for an hour scale to end up a few pixels out from what it is measuring.
  it('puts the axis in the first track and one track per day after it', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const grid = container.querySelector<HTMLElement>('.grid-container');

    expect(grid?.style.gridTemplateColumns).toBe('max-content repeat(3, minmax(0, 1fr))');
    expect(grid?.style.overflowX).toBe('');
  });

  it('keeps each day at min_day_width and scrolls sideways when cramp runs out of width', () => {
    // Backlog item 663: a crammed grid's days hold min_day_width rather than a 2rem floor, and
    // only while crammed; with room, a grid configured to cramp fits its days as any grid does.
    const config = buildConfig({
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 7, min_days_fallback: 'cramp', axis_width: '128px' },
    });
    const events = [timed(17, '09:00', '10:00', 'Standup')];
    const crammed = renderGrid(events, config, null, undefined, undefined, false, true);
    const grid = requireElement<HTMLElement>(crammed, '.grid-container');

    expect(grid.style.gridTemplateColumns).toBe('128px repeat(7, minmax(100px, 1fr))');
    // The events area scrolls them, as it scrolls Columns' (`days-scroll` on the card), and takes
    // the tab stop; the grid itself scrolls nothing.
    expect(grid.style.overflowX).toBe('');
    expect(grid.tabIndex).toBe(-1);
    expect(crammed.querySelectorAll('.grid-day-body')).toHaveLength(7);
    // Its corners cover the axis it pins; with no axis drawn there is none to cover.
    expect(grid.classList.contains('axis-pinned')).toBe(true);
    const bare = buildConfig({
      view: 'grid',
      days_to_show: 7,
      time_grid: {
        min_days_to_show: 7,
        min_days_fallback: 'cramp',
        axis_width: '60px',
        show_axis_labels: false,
      },
    });
    const noAxis = requireElement<HTMLElement>(
      renderGrid(events, bare, null, undefined, undefined, false, true),
      '.grid-container',
    );
    expect(noAxis.querySelector('.grid-axis')).toBeNull();
    expect(noAxis.classList.contains('axis-pinned')).toBe(false);

    const roomy = requireElement<HTMLElement>(renderGrid(events, config), '.grid-container');
    expect(roomy.style.gridTemplateColumns).toBe('128px repeat(7, minmax(0, 1fr))');
    expect(roomy.classList.contains('axis-pinned')).toBe(false);
  });

  it('places every row against that template by column and row', () => {
    const container = renderGrid([allDay('2026-06-17', '2026-06-19', 'Trip')]);

    expect(
      container.querySelector<HTMLElement>('.grid-day-header')?.style.gridRow,
      'day headers are row 2',
    ).toBe('2');
    expect(
      container.querySelector<HTMLElement>('.grid-allday-band')?.style.gridRow,
      'the all-day band is row 3',
    ).toBe('3');
    expect(
      container.querySelector<HTMLElement>('.grid-day-body')?.style.gridRow,
      'the time body is row 4',
    ).toBe('4');
  });

  it('offsets day tracks by one to clear the axis gutter', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const columns = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body')).map(
      (element) => element.style.gridColumn,
    );

    expect(columns).toEqual(['2', '3', '4']);
  });

  it('places all-day banners on the same day tracks as the time body', () => {
    const container = renderGrid([
      timed(17, '09:00', '10:00', 'Standup'),
      allDay('2026-06-17', '2026-06-18', 'Workshop'),
      allDay('2026-06-17', '2026-06-20', 'Trip'),
    ]);
    const band = requireElement<HTMLElement>(container, '.grid-allday-band');
    const bodyColumns = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body')).map(
      (element) => element.style.gridColumn,
    );
    const banners = Array.from(container.querySelectorAll<HTMLElement>('.grid-banner'));

    expect(
      band.style.gridTemplateColumns,
      'the band must reuse the parent grid tracks, not repeat an empty max-content gutter',
    ).toBe('subgrid');
    expect(banners.map((banner) => banner.style.gridColumn)).toEqual(['2 / span 3', '2 / span 1']);
    expect(banners[1].style.gridColumn.split(' / ')[0]).toBe(bodyColumns[0]);
  });

  it('carries shared day-state classes onto the grid header', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const headers = Array.from(container.querySelectorAll('.grid-day-header'));

    expect(headers.map((header) => header.classList.contains('today'))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('renders nothing but an empty container for no days', () => {
    const container = document.createElement('div');
    litRender(
      Grid.renderGridGroupedEvents([], buildConfig({ view: 'grid' }), 'en', undefined, null),
      container,
    );

    expect(container.querySelector('.grid-container')).not.toBeNull();
    expect(container.querySelectorAll('.grid-event')).toHaveLength(0);
  });
});

describe('a fixed height compresses the hours down to a floor, a max height does not', () => {
  // The event blocks are already percentages (see "uses percentages, never pixels"), but a
  // percentage of what? The body row is `hour_height * bandHours` pixels by default, a fixed
  // scale that cannot shrink, so a `height` smaller than the content scrolled instead of
  // compressing -- the feature `docs/features/grid-view.md` and the `.grid-container`
  // stylesheet comment both promise. Compression needs the body row to become fractional
  // AND the container at least a definite `100%` so the `1fr` has room to resolve, and a
  // minimum an hour, so the hours never shrink below a readable height.
  function container(node: ParentNode): HTMLElement {
    return requireElement<HTMLElement>(node, '.grid-container');
  }
  function bodyHeightVar(node: ParentNode): string {
    return container(node).style.getPropertyValue('--calendar-card-grid-body-height');
  }
  const oneEvent = [timed(17, '09:00', '10:00', 'Standup')];
  // The default band, 07:00 to 22:00, at the floor of 24px an hour.
  const FLOOR = 'minmax(calc(15 * min(24px, 48px)), 1fr)';

  it('keeps a pixel scale and no container height at the default auto height', () => {
    const node = renderGrid(oneEvent, buildConfig({ view: 'grid', days_to_show: 3 }));

    expect(bodyHeightVar(node)).toMatch(/^calc\(/);
    expect(container(node).style.minHeight).toBe('');
    expect(container(node).style.height).toBe('');
  });

  it('switches the body row to a fraction with a floor an hour under a fixed height', () => {
    const node = renderGrid(
      oneEvent,
      buildConfig({ view: 'grid', days_to_show: 3, height: '400px' }),
    );

    expect(bodyHeightVar(node)).toBe(FLOOR);
    expect(container(node).style.minHeight).toBe('100%');
    expect(container(node).style.height).toBe('');
  });

  it('compresses the same way where the whole card has a height of its own', () => {
    const node = renderGrid(
      oneEvent,
      buildConfig({ view: 'grid', days_to_show: 3 }),
      null,
      undefined,
      undefined,
      true,
    );

    expect(bodyHeightVar(node)).toBe(FLOOR);
    expect(container(node).style.minHeight).toBe('100%');
  });

  it('keeps a smaller hour_height as the floor, since it was asked for', () => {
    const node = renderGrid(
      oneEvent,
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        height: '400px',
        time_grid: { hour_height: '12px' },
      }),
    );

    expect(bodyHeightVar(node)).toBe('minmax(calc(15 * min(24px, 12px)), 1fr)');
  });

  it('keeps every all-day banner under any height, with no scroller of its own', () => {
    const events = Array.from({ length: 6 }, (_, index) =>
      allDay('2026-06-17', '2026-06-19', `Workshop ${index}`),
    );
    const node = renderGrid(
      events,
      buildConfig({
        view: 'grid',
        height: '12rem',
        time_grid: { allday_band_max_rows: 6 },
      }),
    );

    expect(bodyHeightVar(node)).toBe(FLOOR);
    expect(node.querySelectorAll('.grid-banner')).toHaveLength(6);

    const band = requireElement<HTMLElement>(node, '.grid-allday-band');
    // The band never scrolls, so it is read through its banners and has no tab stop or group.
    expect(band.hasAttribute('tabindex')).toBe(false);
    expect(band.hasAttribute('role')).toBe(false);
    expect(band.hasAttribute('aria-label')).toBe(false);
  });

  it('leaves a max height on the pixel scale so it caps and scrolls rather than compresses', () => {
    const node = renderGrid(
      oneEvent,
      buildConfig({ view: 'grid', days_to_show: 3, max_height: '400px' }),
    );

    expect(bodyHeightVar(node)).toMatch(/^calc\(/);
    expect(container(node).style.minHeight).toBe('');
  });
});

describe('the grid hour axis follows the same clock convention as event times', () => {
  function hassWithLocale(
    language: string,
    time_format: NonNullable<Types.Hass['locale']>['time_format'],
  ) {
    return {
      states: {},
      callApi: vi.fn(),
      callService: vi.fn(),
      locale: { language, time_format },
    } satisfies Types.Hass;
  }

  function axisLabels(container: ParentNode): string[] {
    return Array.from(container.querySelectorAll('.grid-axis-label')).map(
      (label) => axisText(label) ?? '',
    );
  }

  it('honors show_current_week_number, which grid ignored entirely', () => {
    // `gridDay` fixes `weekNumber: null`, so every other grid DOM test returns early from
    // `renderWeekNumbers` and the pill is never drawn once. That is why an option the
    // reference documents globally, and which list and column both honor, did nothing
    // here: the suite could not render the thing it governs. Give the days a real week
    // number so the band is actually reachable.
    const withWeek = (days: Types.EventsByDay[]) => days.map((day) => ({ ...day, weekNumber: 23 }));
    const base = { view: 'grid' as const, days_to_show: 2, show_week_numbers: 'iso' as const };

    const shown = renderGridDays(withWeek([gridDay(3), gridDay(4)]), buildConfig(base));
    expect(shown.querySelector('.column-week-number')).not.toBeNull();
    expect(shown.textContent).toContain('23');

    const hidden = renderGridDays(
      withWeek([gridDay(3), gridDay(4)]),
      buildConfig({ ...base, show_current_week_number: false }),
    );
    expect(hidden.querySelector('.column-week-number')).toBeNull();
  });

  it('renders one week-number cell per day track, offset past the axis gutter', () => {
    const days = [
      { ...gridDay(19), weekNumber: 25 },
      { ...gridDay(20), weekNumber: 25 },
      { ...gridDay(21), weekNumber: 25 },
      { ...gridDay(22), weekNumber: 26 },
    ];
    const container = renderGridDays(
      days,
      buildConfig({ view: 'grid', days_to_show: days.length, show_week_numbers: 'iso' }),
    );
    const cells = Array.from(container.querySelectorAll<HTMLElement>('.column-week-number'));

    expect(cells).toHaveLength(days.length);
    expect(cells.map((cell) => cell.style.gridColumn)).toEqual(['2', '3', '4', '5']);
    expect(cells.map((cell) => cell.style.gridRow)).toEqual(['1', '1', '1', '1']);
  });

  it('shows a second week boundary above the date column it opens', () => {
    const days = [
      { ...gridDay(19), weekNumber: 25 },
      { ...gridDay(20), weekNumber: 25 },
      { ...gridDay(21), weekNumber: 25 },
      { ...gridDay(22), weekNumber: 26 },
    ];
    const container = renderGridDays(
      days,
      buildConfig({ view: 'grid', days_to_show: days.length, show_week_numbers: 'iso' }),
    );

    expect(visibleWeekNumbers(container)).toEqual(['25', null, null, '26']);
  });

  it('suppresses only the first grid week when show_current_week_number is false', () => {
    const days = [
      { ...gridDay(19), weekNumber: 25 },
      { ...gridDay(20), weekNumber: 25 },
      { ...gridDay(21), weekNumber: 25 },
      { ...gridDay(22), weekNumber: 26 },
    ];
    const container = renderGridDays(
      days,
      buildConfig({
        view: 'grid',
        days_to_show: days.length,
        show_week_numbers: 'iso',
        show_current_week_number: false,
      }),
    );

    expect(visibleWeekNumbers(container)).toEqual([null, null, null, '26']);
  });

  it('uses the Home Assistant locale to resolve system time format', () => {
    // Danish, not German. Both are 24-hour, so either proves the axis resolved `'system'`
    // through the locale rather than falling back — but Danish writes its separator as a
    // full stop, so it is the one that also proves the *card's own* formatter drew the
    // event. While these times went through `Intl` the German assertion below passed
    // unchanged, because `14:00` is the one rendering the two agree on character for
    // character; Danish would have read `14.00` and said so.
    const container = renderGrid(
      [timed(17, '14:00', '15:00', 'Review')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '14:00', end_time: '16:00' },
      }),
      hassWithLocale('da', 'language'),
    );

    const drawn = axisLabels(container);

    expect(drawn[0]).not.toContain('PM');
    expect(drawn[0]).toBe('14');
    expect(container.textContent).toContain('14:00');
    expect(container.textContent).not.toContain('14.00');
  });

  it.each([
    ['de', true, ['6', '7', '8']],
    ['en', true, ['6', '7', '8']],
    ['de', false, ['6 AM', '7 AM', '8 AM']],
    ['en', false, ['6 AM', '7 AM', '8 AM']],
  ] as const)('keeps %s axis labels compact in %s-hour mode', (language, use24h, expected) => {
    const container = renderGrid(
      [timed(17, '06:00', '07:00', 'Breakfast')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: use24h,
        time_grid: { start_time: '06:00', end_time: '08:00' },
      }),
      hassWithLocale(language, 'language'),
    );

    expect(axisLabels(container)).toEqual(expected);
  });

  it('keeps axis labels inside a compressed body while preserving their clock position', () => {
    const container = renderGrid(
      [timed(17, '21:00', '22:00', 'Late review')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        height: '100px',
        time_grid: { start_time: '07:00', end_time: '22:00' },
      }),
    );
    const labels = Array.from(container.querySelectorAll<HTMLElement>('.grid-axis-label'));

    // Fifteen hours plus the band's own closing label.
    expect(labels).toHaveLength(16);
    expect(labels[0].style.getPropertyValue('--calendar-card-grid-axis-label-top')).toBe('0%');
    expect(labels.slice(-1)[0]?.style.getPropertyValue('--calendar-card-grid-axis-label-top')).toBe(
      '100%',
    );
    expect(labels.slice(-2)[0]?.style.getPropertyValue('--calendar-card-grid-axis-label-top')).toBe(
      '93.33333333333333%',
    );
  });
});

describe('events sit at their clock time (#300)', () => {
  it('places a block by its start time as a percentage of the band', () => {
    // Default band is 07:00-22:00, i.e. 900 minutes. 09:00 is 120 minutes in.
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const { top } = geometry(container.querySelector('.grid-event')!);

    expect(top).toBeCloseTo((120 / 900) * 100, 6);
  });

  it('places blocks in percentages and clears the hour rule at both owned edges', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const style = container.querySelector<HTMLElement>('.grid-event')!.style;

    // The whole point of percentage geometry: a fixed content height compresses the grid
    // with no re-math, and nothing can disagree with the now line about a pixel scale. The
    // pixel of clearance is composed onto that in the STYLESHEET rather than folded into
    // the percentage, which is what keeps `src/utils/grid.ts` knowing only minutes.
    expect(style.getPropertyValue('--calendar-card-grid-block-top')).toBe('13.333333333333334%');
    expect(style.getPropertyValue('--calendar-card-grid-block-height')).toBe('6.666666666666667%');
    expect(style.top).toBe('');
    expect(style.height).toBe('');

    // Both edges are the event's own, so neither overrides the gap — saying nothing IS
    // asking for the clearance. `tests/stylesheet.test.ts` pins what the default resolves
    // to and how the two are composed.
    expect(blockClearance(container.querySelector('.grid-event')!)).toEqual({
      above: 'inherit',
      below: 'inherit',
    });
  });

  it('skips the clearance at an edge the block is cut off at, and only there', () => {
    // A block running past the band edge is cut off there rather than ending there, so a
    // gap at that edge would say the event stops at the window — the exact claim the
    // dashed clipping marks exist to deny. Every combination, because the three cases are
    // the whole of what this branch can get wrong and a representative one would not
    // notice an edge being skipped on the wrong side.
    const band = () =>
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '07:00', end_time: '19:00' },
      });
    const cases = [
      ['clipped top', timed(18, '06:00', '08:00', 'Early'), { above: '0px', below: 'inherit' }],
      ['clipped bottom', timed(18, '18:00', '21:00', 'Late'), { above: 'inherit', below: '0px' }],
      ['clipped both', timed(18, '06:00', '21:00', 'All day-ish'), { above: '0px', below: '0px' }],
    ] as const;

    for (const [label, event, expected] of cases) {
      const block = requireElement(renderGrid([event], band()), '.grid-event');

      expect(blockClearance(block), label).toEqual(expected);
    }
  });

  // The two upper-edge overrides besides a clipped edge's 0px, spelled once.
  const GAP = 'var(--calendar-card-grid-event-gap)';
  const RULE_SEAM =
    'max(var(--calendar-card-grid-rule-width), var(--calendar-card-grid-event-gap))';
  const clearanceBySummary = (container: HTMLElement) =>
    Object.fromEntries(
      Array.from(container.querySelectorAll('.grid-event')).map((block) => [
        block.querySelector('.event-title')?.textContent?.trim(),
        blockClearance(block),
      ]),
    );

  it('separates blocks that touch off the hour by one gap, not by both clearances', () => {
    // The demo Monday, from the maintainer's report: 12:30 and 13:30 carry no rule, and the
    // two clearances plus a rule allowance for a line that is not drawn left three pixels of
    // empty grid between blocks with not a second between them.
    const clearance = clearanceBySummary(
      renderGrid([
        timed(18, '09:00', '12:30', 'Morning work'),
        timed(18, '12:30', '13:30', 'Family lunch'),
        timed(18, '13:30', '17:30', 'Afternoon work'),
      ]),
    );

    // 17:30 is off every rule too, so the afternoon runs to its end with nothing beneath it.
    expect(clearance).toEqual({
      'Morning work': { above: 'inherit', below: '0px' },
      'Family lunch': { above: GAP, below: '0px' },
      'Afternoon work': { above: GAP, below: '0px' },
    });
  });

  it('draws two events of one length off the hour at one height, whatever starts beneath', () => {
    // The maintainer's second report: a lunch with work resuming right after it ran to 13:30,
    // while a lunch on the next day with nothing after it stopped a pixel short, so the same
    // hour drew at two heights side by side.
    const clearance = clearanceBySummary(
      renderGrid([
        timed(18, '12:30', '13:30', 'Family lunch'),
        timed(18, '13:30', '17:30', 'Work'),
        timed(19, '12:30', '13:30', 'Lunch with Lisa'),
      ]),
    );

    expect(clearance['Lunch with Lisa']).toEqual(clearance['Family lunch']);
    expect(clearance['Lunch with Lisa']).toEqual({ above: GAP, below: '0px' });
  });

  it('lets the rule be the seam between blocks that touch on the hour', () => {
    // One calendar on purpose: with no gap left beside the rule, the seam is all that tells
    // the three apart, so it must never be narrower than the gap — the max() is what keeps
    // `hour_line_width: 0` from merging them into one block.
    const clearance = clearanceBySummary(
      renderGrid([
        timed(18, '09:00', '10:00', 'Standup'),
        timed(18, '10:00', '11:00', 'Planning'),
        timed(18, '11:00', '12:00', 'Review'),
      ]),
    );

    expect(clearance).toEqual({
      Standup: { above: 'inherit', below: '0px' },
      Planning: { above: RULE_SEAM, below: '0px' },
      Review: { above: RULE_SEAM, below: 'inherit' },
    });
  });

  it('reads the ruling from slot_minutes, not from the hour alone', () => {
    // At half-hour slots 12:30 IS ruled, so the same handover that keeps one gap above sits
    // flush under its rule instead. Fails if the body asks about the hour and nothing else.
    const clearance = clearanceBySummary(
      renderGrid(
        [timed(18, '11:00', '12:30', 'Workshop'), timed(18, '12:30', '13:15', 'Lunch')],
        buildConfig({ view: 'grid', days_to_show: 3, time_grid: { slot_minutes: 30 } }),
      ),
    );

    expect(clearance).toEqual({
      Workshop: { above: 'inherit', below: '0px' },
      Lunch: { above: RULE_SEAM, below: '0px' },
    });
  });

  it('clears only the rules a lone block actually meets', () => {
    // No rule at 12:30 or 13:29 to clear, so no allowance for one at either end. A gap of a
    // minute is not a touch, and 14:00 is ruled, so the call stops short of that line.
    const clearance = clearanceBySummary(
      renderGrid([timed(18, '12:30', '13:29', 'Lunch'), timed(18, '13:30', '14:00', 'Call')]),
    );

    expect(clearance).toEqual({
      Lunch: { above: GAP, below: '0px' },
      Call: { above: GAP, below: 'inherit' },
    });
  });

  it('gives a stacked block and its backdrop the same edges, so the two cannot part', () => {
    // Both nested in the review, one after the other: the backdrop is drawn in the stacked
    // block's box from the same geometry, and a backdrop keeping the old gap would show a
    // pixel of the block beneath through the seam.
    const container = renderGrid([
      timed(18, '09:00', '13:00', 'Review'),
      timed(18, '10:00', '11:00', 'Interview'),
      timed(18, '11:00', '12:00', 'Debrief'),
    ]);
    const [, interview, debrief] = Array.from(container.querySelectorAll('.grid-event'));

    expect(interview.classList.contains('grid-event-raised')).toBe(true);
    expect(debrief.classList.contains('grid-event-raised')).toBe(true);
    expect(blockClearance(interview)).toEqual({ above: 'inherit', below: '0px' });
    expect(blockClearance(debrief)).toEqual({ above: RULE_SEAM, below: 'inherit' });
    expect(blockClearance(interview.previousElementSibling!)).toEqual(blockClearance(interview));
    expect(blockClearance(debrief.previousElementSibling!)).toEqual(blockClearance(debrief));
  });

  it('marks a block that starts before the band', () => {
    // Tomorrow, not today: this event ends at 08:00 and the frozen clock is 10:00, so on
    // today it would be filtered as past before the renderer ever saw it.
    const container = renderGrid([timed(18, '06:00', '08:00', 'Early')]);
    const block = container.querySelector('.grid-event')!;

    expect(block.classList.contains('clipped-top')).toBe(true);
    expect(geometry(block).top).toBe(0);
  });

  it('marks a block that runs past the band', () => {
    const container = renderGrid([timed(17, '21:00', '23:30', 'Late')]);

    expect(container.querySelector('.grid-event')!.classList.contains('clipped-bottom')).toBe(true);
  });

  it('dims a past timed block when past events are shown', () => {
    const container = renderGrid(
      [timed(17, '08:00', '09:00', 'Past standup')],
      buildConfig({ view: 'grid', show_past_events: true, days_to_show: 3 }),
    );

    expect(container.querySelector('.grid-event')!.classList.contains('past-event')).toBe(true);
  });

  it("keeps today's finished timed blocks in grid view by default", () => {
    const container = renderGrid(
      [timed(17, '08:00', '09:00', 'Past standup')],
      buildConfig({ view: 'grid', days_to_show: 3 }),
    );

    const block = container.querySelector('.grid-event');
    expect(block?.textContent).toContain('Past standup');
    expect(block?.classList.contains('past-event')).toBe(true);
  });

  it('draws nothing for an event wholly outside the band', () => {
    const container = renderGrid([timed(17, '02:00', '03:00', 'Night shift')]);

    expect(container.querySelectorAll('.grid-event')).toHaveLength(0);
  });
});

describe('a block is sized by its duration (#206)', () => {
  // The defining property of the view, and the whole of what #206 asked for.
  it('makes a two-hour event twice the height of a one-hour event', () => {
    const container = renderGrid([
      timed(17, '09:00', '10:00', 'One hour'),
      timed(17, '13:00', '15:00', 'Two hours'),
    ]);

    const [first, second] = Array.from(container.querySelectorAll('.grid-event')).map(geometry);

    expect(second.height).toBeCloseTo(first.height * 2, 6);
  });

  it('scales height with the band, not with a fixed pixel rate', () => {
    const narrow = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '08:00', end_time: '12:00' },
      }),
    );

    // One hour of a four-hour band is 25%, where in the default fifteen-hour band it is
    // a third of that. A pixel-per-minute scale would report the same number for both.
    expect(geometry(narrow.querySelector('.grid-event')!).height).toBeCloseTo(25, 6);
  });

  it('emits geometry that stays inside the visible band', () => {
    const container = renderGrid(
      [timed(17, '16:00', '17:00', 'Ends on the line')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '15:00', end_time: '17:00' },
      }),
    );

    const { top, height } = geometry(requireElement(container, '.grid-event'));

    // This pins the renderer's percentage declaration. It cannot prove browser pixel
    // alignment by itself — happy-dom does no layout — so `stylesheet.test.ts` also pins
    // the `box-sizing` rule that keeps padding and borders inside this emitted height.
    expect(top + height).toBeCloseTo(100, 6);
    expect(top + height).toBeLessThanOrEqual(100.000001);
  });
});

/**
 * A timed event a full day or longer is one banner in the all-day band by default
 * (`multiday_banners`, `tests/grid-multiday-banner.test.ts`). Shorter ones, and longer ones
 * under `multiday_banners: false` (`BLOCKS`), are drawn here: a block on every day.
 */
describe('timed multi-day events stay in the time grid', () => {
  /** Long events drawn as blocks rather than as the default banner. */
  const BLOCKS = { multiday_banners: false };

  function blockTexts(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('.grid-event:not(.grid-event-overflow)')).map(
      (event) => event.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
  }

  /** An evening band, so a block starting late is drawn. Its continuation is not. */
  const EVENING = { start_time: '19:00', end_time: '24:00' };

  /**
   * A block's wording without its invisible bidi isolates: the day count's left-to-right
   * one, and the first-strong ones around each 12-hour reading. Both are pinned on their own
   * ("makes the end and its day count one droppable end, the count isolated").
   */
  function wording(text: string): string {
    return text.replace(/[\u2066\u2068\u2069]/g, '');
  }

  it('renders a three-day timed event in every touched day column', () => {
    const container = renderGrid(
      [timedRange(17, '09:00', 19, '17:00', 'Conference')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: BLOCKS }),
    );
    const columns = Array.from(container.querySelectorAll('.grid-day-body'));

    expect(
      columns.map(
        (column) => column.querySelectorAll('.grid-event:not(.grid-event-overflow)').length,
      ),
    ).toEqual([1, 1, 1]);
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(0);
  });

  it('renders a single-midnight crossing in both touched day columns', () => {
    const container = renderGrid([timedRange(17, '21:30', 18, '08:30', 'Late support')]);
    const columns = Array.from(container.querySelectorAll('.grid-day-body'));

    expect(
      columns.map(
        (column) => column.querySelectorAll('.grid-event:not(.grid-event-overflow)').length,
      ),
    ).toEqual([1, 1, 0]);
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(0);
  });

  it('keeps timed middle segments out of the all-day band even when list splitting is enabled', () => {
    const container = renderGrid(
      [timedRange(17, '09:00', 19, '17:00', 'Conference')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        split_multiday_events: true,
        time_grid: BLOCKS,
      }),
    );

    expect(container.querySelectorAll('.grid-event:not(.grid-event-overflow)')).toHaveLength(3);
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(0);
  });

  it('keeps single-day timed event labels unchanged', () => {
    const container = renderGrid(
      [timed(17, '14:00', '16:00', 'Workshop')],
      buildConfig({ view: 'grid', days_to_show: 3, time_24h: true }),
    );

    expect(blockTexts(container)).toEqual(['Workshop 14:00 - 16:00']);
  });

  it('shows the whole span and the days to its end on a multi-day timed event first segment', () => {
    const container = renderGrid(
      [timedRange(17, '14:00', 19, '11:00', 'Conference Trip')],
      buildConfig({ view: 'grid', days_to_show: 3, time_24h: true, time_grid: BLOCKS }),
    );

    expect(wording(blockTexts(container)[0])).toBe('Conference Trip 14:00 - 11:00 (+2)');
  });

  /**
   * The block's bottom edge is midnight, not the end, and on the last day a card shows, or
   * below the hours it draws, no later block draws the end either. Before #768 this read
   * "22:05" and the end appeared nowhere.
   */
  it('names the end of an event that runs past midnight, with the days to it', () => {
    const container = renderGrid(
      [timedRange(17, '22:05', 18, '01:35', 'Late match')],
      buildConfig({
        view: 'grid',
        days_to_show: 1,
        time_24h: true,
        time_grid: EVENING,
      }),
    );

    expect(blockTexts(container).map(wording)).toEqual(['Late match 22:05 - 1:35 (+1)']);
  });

  it('reads the same span on a 12-hour clock', () => {
    const container = renderGrid(
      [timedRange(17, '22:05', 18, '01:35', 'Late match')],
      buildConfig({ view: 'grid', days_to_show: 2, time_24h: false, time_grid: EVENING }),
    );

    expect(blockTexts(container).map(wording)).toEqual(['Late match 10:05 PM - 1:35 AM (+1)']);
  });

  /**
   * One droppable end, so the fit ladder wraps and drops the end and its count together and
   * a narrow block falls back to the start alone, never to an end without its day. The count
   * is in a left-to-right isolate, because a right-to-left line draws a bare "(+1)" as
   * "(1+)", and a no-break space keeps it on the end's line.
   */
  it('makes the end and its day count one droppable end, the count isolated', () => {
    const container = renderGrid(
      [timedRange(17, '22:05', 18, '01:35', 'Late match')],
      buildConfig({ view: 'grid', days_to_show: 2, time_24h: true, time_grid: EVENING }),
    );
    const block = container.querySelector('.grid-event:not(.grid-event-overflow)');

    expect(block?.querySelector('.time-end')?.textContent).toBe(' - 1:35\u00a0\u2066(+1)\u2069');
  });

  it('shows the start alone with show_end_time off, as a single-day block does', () => {
    const container = renderGrid(
      [timedRange(17, '22:05', 18, '01:35', 'Late match')],
      buildConfig({
        view: 'grid',
        days_to_show: 2,
        time_24h: true,
        show_end_time: false,
        time_grid: EVENING,
      }),
    );

    expect(blockTexts(container)).toEqual(['Late match 22:05']);
    expect(container.querySelector('.time-end')).toBeNull();
  });

  it('folds the countdown after the day count', () => {
    const container = renderGrid(
      [timedRange(17, '22:05', 18, '01:35', 'Late match')],
      buildConfig({
        view: 'grid',
        days_to_show: 2,
        time_24h: true,
        show_countdown: true,
        time_grid: EVENING,
      }),
    );
    const text = container.querySelector('.grid-event:not(.grid-event-overflow) .time-text');
    const end = text?.querySelector('.time-end');
    const countdown = text?.querySelector('.time-countdown');

    expect(end).not.toBeNull();
    expect(countdown).not.toBeNull();
    expect(
      end!.compareDocumentPosition(countdown!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  /**
   * Until the midnight after it starts, which any calendar writes without a day. This block
   * is not split at all, so it used to fall through to the list's phrase, "22:00, ends
   * tomorrow at 0:00": counted from today rather than from the block's day, and too long to
   * give up part of, so a narrow lane dropped the whole time row.
   */
  it('reads an event ending at the next midnight as one day, with no day count', () => {
    const container = renderGrid(
      [timedRange(17, '22:00', 18, '00:00', 'Movie night')],
      buildConfig({ view: 'grid', days_to_show: 2, time_24h: true, time_grid: EVENING }),
    );
    const block = container.querySelector('.grid-event:not(.grid-event-overflow)');

    expect(blockTexts(container)).toEqual(['Movie night 22:00 - 0:00']);
    expect(block?.querySelector('.time-end')?.textContent).toBe(' - 0:00');
  });

  /**
   * The end and its count name one moment. Counting to the last day the event fills would
   * print "(+1)" here, which reads as the start of Thursday, a whole day early.
   */
  it('counts a later midnight end to the date it falls on', () => {
    const container = renderGrid(
      [timedRange(17, '19:00', 19, '00:00', 'Sleepover')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { ...EVENING, ...BLOCKS },
      }),
    );

    expect(blockTexts(container).map(wording)).toEqual([
      'Sleepover 19:00 - 0:00 (+2)',
      'Sleepover',
    ]);
  });

  it('counts the day on an end seconds past midnight, which is not the midnight itself', () => {
    const container = renderGrid(
      [
        {
          start: { dateTime: new Date(2026, 5, 17, 22).toISOString() },
          end: { dateTime: new Date(2026, 5, 18, 0, 0, 30).toISOString() },
          summary: 'Movie night',
          _entityId: 'calendar.personal',
        },
      ],
      buildConfig({ view: 'grid', days_to_show: 1, time_24h: true, time_grid: EVENING }),
    );

    expect(blockTexts(container).map(wording)).toEqual(['Movie night 22:00 - 0:00 (+1)']);
  });

  it('counts the day on a whole day from midnight, which would otherwise read as no time', () => {
    const container = renderGrid(
      [timedRange(17, '00:00', 18, '00:00', 'On call')],
      buildConfig({ view: 'grid', days_to_show: 2, time_24h: true }),
    );

    expect(blockTexts(container).map(wording)).toEqual(['On call 0:00 - 0:00 (+1)']);
  });

  it('shows title only on a continuation whose first day is before the window', () => {
    const container = renderGrid(
      [timedRange(16, '22:00', 17, '02:00', 'Night shift')],
      buildConfig({
        view: 'grid',
        days_to_show: 2,
        time_24h: true,
        time_grid: { start_time: '00:00', end_time: '24:00' },
      }),
    );

    expect(blockTexts(container)).toEqual(['Night shift']);
  });

  it('shows title only on multi-day timed continuation segments', () => {
    const container = renderGrid(
      [timedRange(17, '14:00', 19, '11:00', 'Conference Trip')],
      buildConfig({ view: 'grid', days_to_show: 3, time_24h: true, time_grid: BLOCKS }),
    );

    expect(blockTexts(container).slice(1)).toEqual(['Conference Trip', 'Conference Trip']);
  });

  it('omits countdowns from multi-day timed continuation segments', () => {
    const container = renderGrid(
      [timedRange(17, '14:00', 19, '11:00', 'Conference Trip')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        show_countdown: true,
        time_24h: true,
        time_grid: BLOCKS,
      }),
    );
    const blocks = Array.from(container.querySelectorAll('.grid-event:not(.grid-event-overflow)'));

    expect(blocks[0].querySelector('.time-text > .time-countdown')).not.toBeNull();
    expect(blocks.slice(1).map((block) => block.querySelector('.time-countdown'))).toEqual([
      null,
      null,
    ]);
    expect(blockTexts(container).slice(1)).toEqual(['Conference Trip', 'Conference Trip']);
  });

  it('shows a Tuesday span and title-only Wednesday and Thursday continuations', () => {
    const event = timedRange(23, '22:00', 25, '02:00', 'Overnight Migration');
    const container = renderGridDays(
      [gridDay(23, [event]), gridDay(24), gridDay(25)],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '00:00', end_time: '24:00' },
      }),
    );

    expect(blockTexts(container).map(wording)).toEqual([
      'Overnight Migration 22:00 - 2:00 (+2)',
      'Overnight Migration',
      'Overnight Migration',
    ]);
  });

  it('keeps later timed columns populated when empty grid days are hidden', () => {
    const container = renderGrid(
      [timed(18, '09:00', '10:00', 'Thursday Review'), timed(21, '09:00', '10:00', 'Sunday Plan')],
      buildConfig({ view: 'grid', days_to_show: 7, time_grid: { show_empty_days: false } }),
    );
    const columns = Array.from(container.querySelectorAll('.grid-day-body'));

    expect(columns).toHaveLength(2);
    expect(columns[0].textContent).toContain('Thursday Review');
    expect(columns[1].textContent).toContain('Sunday Plan');
  });
});

/**
 * `overlap_layout: columns`, the side-by-side lanes grid view drew before the cascade
 * became its default. Pinned explicitly: under the default, the later of two overlapping
 * events is drawn over the earlier one instead, so these assertions would describe a
 * layout the default no longer draws.
 */
const columnsConfig = (time_grid: Types.TimeGridOverrides = {}): Types.Config =>
  buildConfig({
    view: 'grid',
    days_to_show: 3,
    time_grid: { overlap_layout: 'columns', ...time_grid },
  });

describe('with overlap_layout: columns, overlapping events share the column', () => {
  it('puts two overlapping events side by side', () => {
    const container = renderGrid(
      [timed(17, '09:00', '11:00', 'Review'), timed(17, '10:00', '12:00', 'Interview')],
      columnsConfig(),
    );

    // Read the emitted attribute, not `style.width`: happy-dom's CSSOM discards a
    // `calc()` containing a custom property, so the property reads empty for a
    // declaration the browser accepts. The assertion is about what the renderer wrote.
    const widths = Array.from(container.querySelectorAll('.grid-event')).map((element) =>
      element.getAttribute('style'),
    );

    expect(widths).toHaveLength(2);
    for (const width of widths) {
      expect(width).toContain('50%');
    }
  });

  it('hands a halved block a full time range in a span the ellipsis rule can reach', () => {
    // The narrow-block regression, at the DOM end. `stylesheet.test.ts` pins the rule that
    // ellipsizes a too-narrow grid time; this pins the half of the claim that lives in the
    // renderer, namely that the rule's selector matches something real. Without it the CSS
    // could target a shape the renderer never emits and every assertion would still pass.
    //
    // Two concurrent events are what make a block narrow: width is the day column divided
    // by the number of overlapping events, and it moves independently of height, which is
    // duration x hour_height. Default config renders one event per slot at full width and
    // so cannot produce this case at all -- a test written on it would pass against the
    // unfixed stylesheet.
    //
    // happy-dom has no layout engine, so "narrow" here is the 50% the renderer wrote, not a
    // measured pixel width. What is measured, in Chromium against the real cascade, is that
    // a block this size cannot hold the string below and that the unfixed rule cut it
    // mid-glyph.
    const container = renderGrid(
      [timed(17, '09:00', '11:00', 'Review'), timed(17, '10:00', '12:00', 'Interview')],
      columnsConfig(),
    );

    const blocks = Array.from(container.querySelectorAll<HTMLElement>('.grid-event'));
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.getAttribute('style')).toContain('50%');
    }

    // The exact selector the grid-only ellipsis rule uses. `:not(.time-text)` excludes the
    // folded-countdown wrapper, which keeps its own wrapping path, and `:not(.allday-badge)`
    // the badge that was excluded from the clamp long ago for this same failure mode.
    const ellipsized = '.time .time-actual > span:not(.time-text):not(.allday-badge)';

    const times = blocks.map((block) => block.querySelector<HTMLElement>('.time .time-actual'));
    expect(times.every((element) => element !== null)).toBe(true);

    const spans = blocks.map((block) => block.querySelector<HTMLElement>(ellipsized));
    // Each 12-hour reading is drawn inside invisible bidi isolates (clock-reading-bidi.test.ts).
    expect(spans.map((span) => span?.textContent?.trim() ?? null)).toEqual([
      '\u20689:00\u00a0AM\u2069 - \u206811:00\u00a0AM\u2069',
      '\u206810:00\u00a0AM\u2069 - \u206812:00\u00a0PM\u2069',
    ]);

    // The renderer hands over the whole range and never shortens it, so shortening is
    // entirely the stylesheet's job -- which is why the defect could only ever be fixed
    // there, and why a renderer-side start-only form would be a different change.
    for (const span of spans) {
      expect(span!.matches(ellipsized)).toBe(true);
      expect(span!.className).toBe('');
    }
  });

  it('leaves a lone event the full width', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);

    expect(container.querySelector('.grid-event')!.getAttribute('style')).toContain('100%');
  });

  it('collapses the excess past the cap into one block that says how many', () => {
    const container = renderGrid(
      [
        timed(17, '09:00', '12:00', 'A'),
        timed(17, '09:15', '12:00', 'B'),
        timed(17, '09:30', '12:00', 'C'),
        timed(17, '09:45', '12:00', 'D'),
      ],
      columnsConfig({ max_simultaneous_events: 2 }),
    );

    const overflow = container.querySelector('.grid-event-overflow');

    expect(overflow, 'the cap should produce an overflow block').not.toBeNull();
    expect(overflow!.classList.contains('grid-event')).toBe(true);
    expect(overflow!.textContent?.trim()).toBe('+2');
  });

  // The day from the side-by-side test card: a conference all day, and three errands that
  // each overlap only it. Each errand is counted where it happens, not in one `+3` block
  // stretched across the hours between them.
  it('counts each hidden event beside a long one in its own block at its own time', () => {
    const container = renderGrid(
      [
        timed(17, '07:00', '22:00', 'Summit'),
        timed(17, '09:00', '10:30', 'Car service'),
        timed(17, '11:30', '12:15', 'Dentist'),
        timed(17, '15:00', '16:00', 'Coffee'),
      ],
      columnsConfig({ max_simultaneous_events: 1 }),
    );

    const overflows = Array.from(container.querySelectorAll('.grid-event-overflow'));

    expect(overflows.map((block) => block.textContent?.trim())).toEqual(['+1', '+1', '+1']);
    const titles = overflows.map((block) => block.getAttribute('title') ?? '');
    for (const [index, name] of ['Car service', 'Dentist', 'Coffee'].entries()) {
      expect(titles[index]).toContain(name);
      expect(titles.filter((title) => title.includes(name))).toHaveLength(1);
    }
  });

  // A cap that drops events silently is worse than no cap, because the card then lies
  // about the day rather than merely crowding it.
  it('names the events it hides on the overflow block', () => {
    const container = renderGrid(
      [
        timed(17, '09:00', '12:00', 'A'),
        timed(17, '09:15', '12:00', 'Hidden one'),
        timed(17, '09:30', '12:00', 'Hidden two'),
      ],
      columnsConfig({ max_simultaneous_events: 1 }),
    );

    const title = container.querySelector('.grid-event-overflow')!.getAttribute('title');

    expect(title).toContain('Hidden one');
    expect(title).toContain('Hidden two');
  });

  it('gives an overflow block the edges of its own span, touching what starts beneath it', () => {
    // The strip's edges are read at an offset past every event block, so a slip there hands
    // it the first event's — which here would claim a rule at 09:30 where there is none.
    const container = renderGrid(
      [
        timed(17, '09:00', '12:30', 'A'),
        timed(17, '09:30', '12:30', 'Hidden'),
        timed(17, '12:30', '13:30', 'Lunch'),
      ],
      columnsConfig({ max_simultaneous_events: 1 }),
    );

    expect(blockClearance(requireElement(container, '.grid-event-overflow'))).toEqual({
      above: 'var(--calendar-card-grid-event-gap)',
      below: '0px',
    });
  });
});

describe('by default, a later event is drawn over a longer one it starts inside', () => {
  const styleOf = (block: Element) => block.getAttribute('style') ?? '';
  // The attribute is serialized without a space after each colon; tolerate either.
  const declares = (block: Element, property: string, value: string) =>
    new RegExp(`(?:^|;)\\s*${property}:\\s*${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(
      styleOf(block),
    );

  it('nests it one indent in, running to the right edge, with the host keeping the rest', () => {
    const [review, interview] = Array.from(
      renderGrid([
        timed(17, '09:00', '12:00', 'Review'),
        timed(17, '10:00', '11:00', 'Interview'),
      ]).querySelectorAll('.grid-event'),
    );

    // The emitted attribute, for the reason the side-by-side tests above give.
    expect(declares(review, 'inset-inline-start', 'calc(0% +')).toBe(true);
    expect(declares(review, 'width', 'calc(100% -')).toBe(true);
    // ...and the matcher can say no: the same block is not a half-width lane.
    expect(declares(review, 'width', 'calc(50% -')).toBe(false);
    expect(
      declares(interview, 'inset-inline-start', `calc(${GridUtils.CASCADE_INDENT_PCT}% +`),
    ).toBe(true);
    expect(declares(interview, 'width', `calc(${100 - GridUtils.CASCADE_INDENT_PCT}% -`)).toBe(
      true,
    );
    expect(interview.classList.contains('grid-event-raised')).toBe(true);
    expect(review.classList.contains('grid-event-raised')).toBe(false);

    // The host's text keeps to the hour above the interview: 60 of its 180 minutes.
    expect(review.classList.contains('grid-event-content-limited')).toBe(true);
    expect(
      (review as HTMLElement).style.getPropertyValue('--calendar-card-grid-text-block-ratio'),
    ).toBe(String(60 / 180));
    expect(styleOf(review)).not.toContain('--calendar-card-grid-text-inline-ratio');
    expect(interview.classList.contains('grid-event-content-limited')).toBe(false);
  });

  it('keeps events that start together side by side, the longer first', () => {
    const [office, standup] = Array.from(
      renderGrid([
        timed(17, '09:00', '09:15', 'Standup'),
        timed(17, '09:00', '17:00', 'Office'),
      ]).querySelectorAll('.grid-event'),
    );

    expect(office.textContent).toContain('Office');
    expect(declares(office, 'inset-inline-start', 'calc(0% +')).toBe(true);
    expect(declares(standup, 'inset-inline-start', 'calc(50% +')).toBe(true);
    expect(standup.classList.contains('grid-event-raised')).toBe(true);

    // The office extends under the standup, which is over within the quarter hour, but its
    // text keeps to its own half: the standup covers the other half of its header.
    expect(declares(office, 'width', 'calc(100% -')).toBe(true);
    expect(
      (office as HTMLElement).style.getPropertyValue('--calendar-card-grid-text-inline-ratio'),
    ).toBe('0.5');
  });

  // The stylesheet's rule for a selector, whitespace collapsed, so a declaration can be
  // matched whole whatever line breaks and bracket padding Prettier gave it. A rule follows either another
  // rule's brace or the close of the comment above it.
  const ruleBody = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const body = new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(
      cardStyles.cssText,
    )?.[1];
    return (body ?? '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
  };

  it('fills a stacked block like any other, over a backdrop drawn just before it', () => {
    const plane = renderGrid([
      timed(17, '09:00', '12:00', 'Review'),
      timed(17, '10:00', '11:00', 'Interview'),
    ]).querySelector('.grid-day-plane');
    const blocks = plane?.querySelectorAll('.grid-event') ?? [];
    const value = (element: Element | null | undefined, property: string) =>
      new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(styleOf(element!))?.[1].trim();

    expect(blocks).toHaveLength(2);
    // The same translucent tint as the block beneath: the backdrop is what hides that block.
    const tint = value(blocks[0], 'background-color');
    expect(tint, 'no fill on the block beneath').toBeDefined();
    expect(value(blocks[1], 'background-color')).toBe(tint);

    // One backdrop, immediately before the stacked block, in exactly its box.
    expect(plane?.querySelectorAll('.grid-event-backdrop')).toHaveLength(1);
    const backdrop = blocks[1].previousElementSibling;
    expect(backdrop?.classList.contains('grid-event-backdrop')).toBe(true);
    expect(backdrop?.getAttribute('aria-hidden')).toBe('true');
    expect(blocks[0].previousElementSibling?.classList.contains('grid-event-backdrop')).not.toBe(
      true,
    );
    for (const property of [
      '--calendar-card-grid-block-top',
      '--calendar-card-grid-block-height',
      'inset-inline-start',
      'width',
    ]) {
      expect(value(backdrop, property), property).toBe(value(blocks[1], property));
    }
    // Its top again in container units, so the copied rules can be lined up with the band.
    const top = /^([\d.]+)%$/.exec(value(blocks[1], '--calendar-card-grid-block-top') ?? '')?.[1];
    expect(top, 'no percentage top on the stacked block').toBeDefined();
    expect(value(backdrop, '--calendar-card-grid-raised-top')).toBe(`${top}cqh`);
    expect(
      backdrop?.querySelector(':scope > .grid-event-backdrop-ground > .grid-event-backdrop-rules'),
    ).not.toBeNull();
  });

  it('rebuilds the backdrop a block standing alone would have, scaled by the card alpha', () => {
    const backdrop = ruleBody('.grid-event-backdrop');
    const ground = ruleBody('.grid-event-backdrop-ground');
    const copied = ruleBody('.grid-event-backdrop-rules');
    const pattern = /background-image: ([^;]*)/.exec(ruleBody('.grid-rules'))?.[1] ?? '';

    expect(pattern, 'no rule pattern on .grid-rules').toContain('repeating-linear-gradient(');
    // The very pattern the grid paints, not a second copy of it, so the two cannot drift.
    expect(copied).toContain(`background-image: ${pattern}`);
    // Sized to the band and shifted up by the backdrop's own top, both in container units,
    // so its stops resolve against the same height as .grid-rules' do...
    expect(copied).toContain('background-size: 100% 100cqh');
    expect(copied).toContain('background-position: 0 var(--calendar-card-grid-backdrop-rules-y)');
    expect(backdrop).toContain('var(--calendar-card-grid-raised-top)');
    expect(ruleBody('.grid-day-plane')).toContain('container-type: size');
    // ...which only holds if the backdrop is not a size container itself.
    expect(backdrop).toContain('container: none');
    // .grid-rules' own mask, so the copy cannot draw the row the band's frame rule owns.
    expect(copied).toContain(
      'mask-image: linear-gradient(to bottom, transparent 0 var(--calendar-card-grid-rule-width), #000 var(--calendar-card-grid-rule-width))',
    );
    expect(copied).toContain('mask-position: 0 var(--calendar-card-grid-backdrop-rules-y)');

    // The card's own color underneath, and the copies masked by its alpha: on a translucent
    // card the originals still show through by what the base leaves, so full-strength copies
    // would draw every line inside a stacked block twice.
    expect(backdrop).toContain('background-color: var(--calendar-card-grid-backdrop-base)');
    expect(backdrop).toContain(
      '--calendar-card-grid-backdrop-base: var(--calendar-card-background-color, var(--card-background-color))',
    );
    expect(ground).toContain(
      'mask-image: linear-gradient(var(--calendar-card-grid-backdrop-base), var(--calendar-card-grid-backdrop-base))',
    );
    // The weekend tint is part of what a stacked block hides, so it is part of the copy.
    expect(ruleBody('.grid-day-body.weekend .grid-event-backdrop-ground')).toContain(
      'background-color: var(--calendar-card-grid-weekend, transparent)',
    );
  });

  it('draws its blocks in a size container the now-line stays out of', () => {
    const body = renderGrid(
      [timed(17, '09:00', '12:00', 'Review'), timed(17, '10:00', '11:00', 'Interview')],
      buildConfig({ view: 'grid', days_to_show: 3 }),
    ).querySelector('.grid-day-body');
    const plane = body?.querySelector(':scope > .grid-day-plane');

    expect(plane, 'no plane in the day body').not.toBeNull();
    expect(plane?.querySelectorAll(':scope > .grid-event')).toHaveLength(2);
    expect(plane?.querySelectorAll(':scope > .grid-event-backdrop')).toHaveLength(1);
    expect(
      body?.querySelectorAll(':scope > .grid-event, :scope > .grid-event-backdrop'),
    ).toHaveLength(0);
  });

  // Two events from one calendar have identical fills, so without an outline the edge of
  // one stacked on the other is lost. Each block outlines itself in its own accent.
  it('outlines a stacked block in its own accent, and nothing beneath it', () => {
    const blocks = renderGrid(
      [
        timed(17, '09:00', '12:00', 'Review', 'calendar.work'),
        timed(17, '10:00', '11:00', 'Interview', 'calendar.home'),
      ],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        entities: [
          { entity: 'calendar.work', accent_color: '#03a9f4' },
          { entity: 'calendar.home', accent_color: '#ff6c92' },
        ],
      }),
    ).querySelectorAll('.grid-event');
    const value = (block: Element, property: string) =>
      new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(styleOf(block))?.[1].trim();

    expect(blocks[1].classList.contains('grid-event-raised')).toBe(true);
    // Each block carries its own accent, which its bar and, when raised, its outline read.
    expect(value(blocks[1], '--calendar-card-event-accent-bar-color')).toBe('#ff6c92');
    expect(value(blocks[0], '--calendar-card-event-accent-bar-color')).toBe('#03a9f4');
    // Only the raised block draws the outline: the rule is scoped to it.
    expect(blocks[0].classList.contains('grid-event-raised')).toBe(false);

    // A hairline at 20% strength, drawn inside the block so it takes no room from the text.
    // Quiet on purpose: enough to show where the block ends, too little to frame it.
    const outline = ruleBody('.grid-event-raised > .grid-event-accessible::before');
    expect(outline).toContain(
      'border: 1px solid color-mix(in srgb, var(--calendar-card-event-accent-bar-color, transparent) 20%, transparent)',
    );
    // Under the text and over the fill, as the inset shadow it replaced was, which needs the
    // block to be a stacking context of its own.
    expect(outline).toContain('z-index: -1');
    expect(ruleBody('.grid-event-raised')).toContain('isolation: isolate');
    expect(ruleBody('.grid-event-raised')).not.toContain('box-shadow');
  });

  it('closes the outline on all four sides, now the accent bar sits inside the block', () => {
    const outline = ruleBody('.grid-event-raised > .grid-event-accessible::before');

    // The bar used to be a border on the leading edge, and the outline left that side to
    // it. It is 3px inside the block now, so the outline is the block's edge all around,
    // with the block's own corners, whatever vertical_line_width says.
    expect(outline).toContain('border-radius: 4px');
    expect(outline).not.toContain('border-inline-start');
    expect(outline).not.toContain('line-width-vertical');
    // ...and square off where the block itself does.
    expect(ruleBody('.grid-event-raised.clipped-top > .grid-event-accessible::before')).toContain(
      'border-start-start-radius: 0',
    );
    expect(
      ruleBody('.grid-event-raised.clipped-bottom > .grid-event-accessible::before'),
    ).toContain('border-end-end-radius: 0');
  });

  it('is the default, and overlap_layout: columns draws the lanes instead', () => {
    const events = [
      timed(17, '09:00', '12:00', 'Review'),
      timed(17, '10:00', '11:00', 'Interview'),
    ];
    const cascade = renderGrid(events).querySelectorAll('.grid-event');
    const columns = renderGrid(events, columnsConfig()).querySelectorAll('.grid-event');

    expect(cascade[1].classList.contains('grid-event-raised')).toBe(true);
    for (const block of columns) {
      expect(declares(block, 'width', 'calc(50% -')).toBe(true);
      expect(block.classList.contains('grid-event-raised')).toBe(false);
      expect(block.classList.contains('grid-event-content-limited')).toBe(false);
    }
  });

  it('never lets a lane extend under the overflow block, which is painted over everything', () => {
    const container = renderGrid(
      [
        timed(17, '09:00', '12:00', 'A'),
        timed(17, '09:05', '12:00', 'B'),
        timed(17, '09:10', '12:00', 'C'),
      ],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { max_simultaneous_events: 2 } }),
    );
    const blocks = Array.from(container.querySelectorAll('.grid-event:not(.grid-event-overflow)'));
    const overflow = container.querySelector('.grid-event-overflow');

    expect(overflow?.textContent?.trim()).toBe('+1');
    // Unmeasured, the strip takes its bound, a quarter. A extends under B but stops where
    // the strip starts.
    expect(declares(overflow!, 'inset-inline-start', 'calc(75% +')).toBe(true);
    expect(declares(blocks[0], 'width', 'calc(75% -')).toBe(true);
    expect(declares(blocks[1], 'inset-inline-start', 'calc(37.5% +')).toBe(true);
  });

  it.each([
    ['stacked', undefined],
    ['side by side', 'columns'],
  ] as const)(
    'leaves the count a narrow strip and the event it draws the rest (%s)',
    (_layout, overlapLayout) => {
      const container = renderGrid(
        [timed(17, '09:00', '12:00', 'Workshop'), timed(17, '09:10', '10:00', 'Call')],
        buildConfig({
          view: 'grid',
          days_to_show: 3,
          time_grid: { max_simultaneous_events: 1, overlap_layout: overlapLayout },
        }),
        null,
        undefined,
        7,
      );
      const workshop = container.querySelector('.grid-event:not(.grid-event-overflow)')!;
      const strip = container.querySelector('.grid-event-overflow')!;

      expect(workshop.textContent).toContain('Workshop');
      expect(strip.textContent?.trim()).toBe('+1');
      // The width the host measured for the count, not a lane of its own: at a cap of one
      // that was half the column, taken from the one event on screen.
      expect(declares(strip, 'inset-inline-start', 'calc(93% +')).toBe(true);
      expect(declares(strip, 'width', 'calc(7% -')).toBe(true);
      expect(declares(workshop, 'width', 'calc(93% -')).toBe(true);
    },
  );
});

describe('all-day events go in the band, not the body', () => {
  it('draws an all-day event as a banner rather than a block', () => {
    const container = renderGrid([allDay('2026-06-17', '2026-06-18', 'Public holiday')]);

    expect(container.querySelectorAll('.grid-banner')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-event')).toHaveLength(0);
  });

  it('leaves the axis gutter empty beside the all-day band', () => {
    // The band carried a translated `all day` label here for one build. It was dropped
    // because it cost the gutter its width -- the axis sizes to its widest label, and
    // that label was far wider than any hour -- while telling the reader something a row
    // of banners above the hour grid already says.
    const container = renderGrid([allDay('2026-06-17', '2026-06-18', 'Public holiday')]);

    expect(container.querySelector('.grid-allday-axis')).toBeNull();
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(1);
  });

  // One banner across its days, rather than one chip per day, is what makes a multi-day
  // event read as a single thing.
  it('spans a multi-day event across its columns as one banner', () => {
    const container = renderGrid([allDay('2026-06-17', '2026-06-20', 'Conference')]);
    const banners = container.querySelectorAll<HTMLElement>('.grid-banner');

    expect(banners).toHaveLength(1);
    expect(banners[0].style.gridColumn).toBe('2 / span 3');
  });

  it('marks a banner that runs past the last column', () => {
    const container = renderGrid([allDay('2026-06-18', '2026-06-25', 'Long trip')]);
    const banner = container.querySelector('.grid-banner')!;

    expect(banner.classList.contains('continues-after')).toBe(true);
    // The other end terminates inside the window, so it must not be marked. The stylesheet
    // rounds an unmarked end fully and squares a marked one, so a banner carrying both
    // classes says nothing about where it starts or ends.
    expect(banner.classList.contains('continues-before')).toBe(false);
  });

  it('marks a banner that began before the first column, and only that end', () => {
    // The default window opens on the frozen today, so an event starting three days
    // earlier is clipped at the leading edge and terminates inside it.
    const container = renderGrid([allDay('2026-06-14', '2026-06-19', 'Long trip')]);
    const banner = container.querySelector('.grid-banner')!;

    expect(banner.classList.contains('continues-before')).toBe(true);
    expect(banner.classList.contains('continues-after')).toBe(false);
  });

  it('marks neither end of a banner that starts and ends on screen', () => {
    const banner = renderGrid([allDay('2026-06-18', '2026-06-20', 'Workshop')]).querySelector(
      '.grid-banner',
    )!;

    expect(banner.classList.contains('continues-before')).toBe(false);
    expect(banner.classList.contains('continues-after')).toBe(false);
  });

  it('stacks two overlapping banners onto separate rows', () => {
    const container = renderGrid([
      allDay('2026-06-17', '2026-06-20', 'Conference'),
      allDay('2026-06-18', '2026-06-19', 'Bin day'),
    ]);

    const rows = Array.from(container.querySelectorAll<HTMLElement>('.grid-banner')).map(
      (element) => element.style.gridRow,
    );

    expect(new Set(rows).size, 'overlapping banners must not share a row').toBe(2);
  });

  it('keeps distinct all-day events when their visible fields are identical', () => {
    // Calendar payloads carry no stable event id, so equal title, calendar and dates do not
    // establish identity. The source interval shared by daily occurrences identifies one
    // banner; separate source objects must still occupy separate rows.
    const container = renderGrid([
      allDay('2026-06-17', '2026-06-18', 'Day off'),
      allDay('2026-06-17', '2026-06-18', 'Day off'),
    ]);
    const banners = Array.from(container.querySelectorAll<HTMLElement>('.grid-banner'));

    expect(banners).toHaveLength(2);
    expect(banners.map((banner) => banner.style.gridRow)).toEqual(['1', '2']);
  });

  it('packs two non-overlapping banners onto the same row', () => {
    const container = renderGrid([
      allDay('2026-06-17', '2026-06-18', 'Monday thing'),
      allDay('2026-06-19', '2026-06-20', 'Wednesday thing'),
    ]);

    const rows = Array.from(container.querySelectorAll<HTMLElement>('.grid-banner')).map(
      (element) => element.style.gridRow,
    );

    expect(new Set(rows).size).toBe(1);
  });

  it('keeps a day’s last band row for "+N more" where it has more banners than rows', () => {
    const days = [
      gridDay(17, [
        allDay('2026-06-17', '2026-06-20', 'Trip'),
        allDay('2026-06-17', '2026-06-18', 'Workshop'),
        allDay('2026-06-17', '2026-06-18', 'Birthday'),
      ]),
      gridDay(18),
      gridDay(19),
    ];
    const container = renderGridDays(
      days,
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { allday_band_max_rows: 2 } }),
    );
    const banners = Array.from(container.querySelectorAll<HTMLElement>('.grid-banner'));

    // Wednesday's three need three rows: its second is "+2 more", for Workshop and Birthday.
    expect(banners.map((banner) => banner.textContent?.trim())).toEqual(['Trip']);
    const more = requireElement<HTMLElement>(container, '.grid-more');
    expect([more.style.gridColumn, more.style.gridRow, more.textContent?.trim()]).toEqual([
      '2',
      '2',
      '+2 more',
    ]);
    expect(more.getAttribute('aria-label')).toBe('+2 more, Wednesday, June 17');
    expect(container.querySelectorAll('.grid-more')).toHaveLength(1);
    expect(requireElement<HTMLElement>(container, '.grid-allday-band').style.gridTemplateRows).toBe(
      'repeat(2, auto)',
    );
  });

  it('sizes a day\'s all-day "+N more" alike under a finger and a mouse', () => {
    // Events stay as small under a finger as under a mouse, so the button takes no touch size.
    const rules = declarations(cardStyles.cssText).filter(
      (d) =>
        d.selectors.some((x) => x.includes('.grid-more')) && d.at.some((a) => /pointer/.test(a)),
    );
    expect(rules).toEqual([]);
  });

  it('counts a banner in every day it spans where one of them keeps its one row', () => {
    const container = renderGridDays(
      [
        gridDay(17, [
          allDay('2026-06-17', '2026-06-20', 'Trip'),
          allDay('2026-06-18', '2026-06-19', 'Hidden conflict'),
        ]),
        gridDay(18),
        gridDay(19),
      ],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { allday_band_max_rows: 1 } }),
    );

    // Thursday cannot show both, so its row is "+2 more"; Trip, which spans it, is counted on
    // every day it spans, as a month's bar is.
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(0);
    expect(
      Array.from(container.querySelectorAll<HTMLElement>('.grid-more')).map(
        (more) => `${more.style.gridColumn}/${more.style.gridRow} ${more.textContent?.trim()}`,
      ),
    ).toEqual(['2/1 +1 more', '3/1 +2 more', '4/1 +1 more']);
    expect(requireElement<HTMLElement>(container, '.grid-allday-band').style.gridTemplateRows).toBe(
      'repeat(1, auto)',
    );
  });

  it.each([
    [0.5, 1],
    [1, 1],
    [1.5, 1],
    [2, 2],
    [2.75, 2],
  ])('uses whole rows and lanes for a cap of %s', (cap, expected) => {
    const container = renderGrid(
      [
        ...Array.from({ length: 4 }, (_, index) =>
          allDay('2026-06-17', '2026-06-18', `Festival ${index}`),
        ),
        ...Array.from({ length: 4 }, (_, index) =>
          timed(17, '12:00', '13:00', `Workshop ${index}`),
        ),
      ],
      buildConfig({
        view: 'grid',
        days_to_show: 1,
        time_grid: { allday_band_max_rows: cap, max_simultaneous_events: cap },
      }),
    );

    expect(container.querySelectorAll('.grid-event:not(.grid-event-overflow)')).toHaveLength(
      expected,
    );
    // The band's last row is the day's "+N more".
    expect(container.querySelectorAll('.grid-banner')).toHaveLength(expected - 1);
    expect(container.querySelector('.grid-more')?.textContent?.trim()).toBe(
      `+${4 - expected + 1} more`,
    );
    expect(container.querySelector('.grid-event-overflow-label')?.textContent).toContain(
      `+${4 - expected}`,
    );
  });

  it('sizes the all-day band from rows actually used rather than the configured cap', () => {
    const container = renderGrid(
      [allDay('2026-06-17', '2026-06-18', 'Only banner')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { allday_band_max_rows: 3 } }),
    );

    expect(requireElement<HTMLElement>(container, '.grid-allday-band').style.gridTemplateRows).toBe(
      'repeat(1, auto)',
    );
  });

  it('keeps a later multi-day banner when empty grid days are hidden', () => {
    const container = renderGrid(
      [
        timed(18, '09:00', '10:00', 'Thursday Review'),
        allDay('2026-06-21', '2026-06-23', 'Sunday Trip'),
        timed(22, '09:00', '10:00', 'Monday Review'),
      ],
      buildConfig({ view: 'grid', days_to_show: 7, time_grid: { show_empty_days: false } }),
    );
    const banner = requireElement<HTMLElement>(container, '.grid-banner');

    expect(banner.textContent).toContain('Sunday Trip');
    expect(banner.style.gridColumn).toBe('3 / span 2');
  });

  it('costs no height when there are no all-day events', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);

    expect(container.querySelector('.grid-allday-band')).toBeNull();
  });
});

describe('separators between grid days', () => {
  function spanConfig(overrides: Partial<Types.Config> = {}): Types.Config {
    return buildConfig({
      view: 'grid',
      days_to_show: 15,
      ...overrides,
    });
  }

  /**
   * The grid's own pieces of what runs the length of a day column, its day rules and tints:
   * those down the hours, or down the band and the hours while there is no band. While there
   * is one, the band's piece of each is drawn in the band's own box (`.grid-allday-row`), which
   * the pinned head tests below hold to these.
   */
  function own(container: ParentNode, selector: string): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(`.grid-container > ${selector}`));
  }

  function separators(container: HTMLElement): HTMLElement[] {
    return own(container, '.grid-separator');
  }

  function separatorSummary(overrides: Partial<Types.Config>) {
    const container = renderGrid(EVENTS, spanConfig({ days_to_show: 30, ...overrides }));
    const rules = separators(container);

    return {
      day: rules.filter((rule) => rule.classList.contains('grid-separator-day')),
      week: rules.filter((rule) => rule.classList.contains('grid-separator-week')),
      month: rules.filter((rule) => rule.classList.contains('grid-separator-month')),
    };
  }

  it.each([
    ['defaults', {}, 29, 0, 0, '1px'],
    ['card-level day width 3px', { day_separator_width: '3px' }, 29, 0, 0, '1px'],
    ['card-level day width 0px', { day_separator_width: '0px' }, 29, 0, 0, '1px'],
    ['week width 4px', { week_separator_width: '4px' }, 25, 4, 0, '4px'],
    ['month width 5px', { month_separator_width: '5px' }, 28, 0, 1, '5px'],
  ] as const)(
    'matches the 30-day separator probe for %s',
    (_label, overrides, expectedDay, expectedWeek, expectedMonth, appliedWidth) => {
      const summary = separatorSummary(overrides);

      expect(summary.day).toHaveLength(expectedDay);
      expect(summary.week).toHaveLength(expectedWeek);
      expect(summary.month).toHaveLength(expectedMonth);

      const applied =
        summary.month[0]?.style.width ??
        summary.week[0]?.style.width ??
        summary.day[0]?.style.width;
      expect(applied).toBe(appliedWidth);
    },
  );

  it('draws day separators by default in grid view', () => {
    const container = renderGrid(EVENTS, spanConfig());
    const rules = separators(container);

    // Grid view overrides `day_separator_width` to 1px, unlike list and column view,
    // because a time grid with no vertical rulings leaves the shared axis visually
    // detached from its day columns. One pixel rather than the 0.5px hairline it shipped
    // as: a sub-pixel rule lands differently on every device ratio, and the whole grid is
    // now one width so the frame reads as one system rather than as three weights.
    expect(rules).toHaveLength(14);
    expect(rules.every((rule) => rule.classList.contains('grid-separator-day'))).toBe(true);
    expect(new Set(rules.map((rule) => rule.style.width))).toEqual(new Set(['1px']));
  });

  it('uses the existing day separator options for grid rules', () => {
    const config = spanConfig({ day_separator_width: '0px', day_separator_color: 'rgb(1, 2, 3)' });
    // Both halves of the rule are grid-divergent defaults, so both are set in the block.
    // A top-level value reaches neither, which is what the assertions below also prove.
    config.time_grid = { day_separator_width: '2px', day_separator_color: 'rgb(4, 5, 6)' };

    const container = renderGrid(EVENTS, config);
    const rule = requireElement<HTMLElement>(container, '.grid-separator-day');

    expect(rule.style.width).toBe('2px');
    expect(rule.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe('rgb(4, 5, 6)');
  });

  it('rules the grid and the hour lines at one strength, from two options', () => {
    // The two families are one system in the reader's eye, so a vertical day rule and a
    // horizontal hour rule have to carry the same ink at the shipped defaults. They did
    // not: the slot gradient and the hour gradient coincide at the shipped
    // `slot_minutes: 60` and translucent ink composites, so an hour rule measured
    // rgb(197, 197, 197) on the deployed build where a day rule of the same color and
    // width measured rgb(224, 224, 224).
    //
    // Two options now, not one. `day_separator_*` means the rule between two days and has
    // since the card shipped; driving the hour rules from it as well made a card-wide
    // option quietly mean something else in one view. So this reconciles the two shipped
    // DEFAULTS against each other rather than pinning one value read twice — read from the
    // tables rather than from a literal, so a change to either is visible here.
    const container = renderGrid(EVENTS, spanConfig());
    const plain = requireElement<HTMLElement>(container, '.grid-separator-day');
    // The rule pattern is described on the container, which both of its painters inherit.
    const hourly = requireElement<HTMLElement>(container, '.grid-container');
    const vertical = ViewConfig.TIME_GRID_DEFAULT_OVERRIDES.day_separator_color;
    const horizontal = ViewConfig.TIME_GRID_DEFAULTS.hour_line_color;

    expect(horizontal, 'the two families must ship the same ink').toBe(vertical);
    expect(plain.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(vertical);
    expect(hourly.style.getPropertyValue('--calendar-card-grid-rule-color')).toBe(horizontal);
    // ...and the slot pattern is switched off where it would only double the hour rule,
    // which is what makes "the same ink" true of the painted result and not just of the
    // value handed over.
    expect(hourly.style.getPropertyValue('--calendar-card-grid-slot-color')).toBe('transparent');

    // The arm that must differ, so the transparency above is a property of the default
    // rather than of the code path: below the hour the slot rules are real, and the
    // doubling where they meet an hour is the hierarchy macOS Calendar draws by hand.
    const denser = requireElement<HTMLElement>(
      renderGrid(
        EVENTS,
        (() => {
          const config = spanConfig();
          config.time_grid = { slot_minutes: 30 };
          return config;
        })(),
      ),
      '.grid-container',
    );

    expect(denser.style.getPropertyValue('--calendar-card-grid-slot-color')).toBe(horizontal);

    // The divergent-default half: a card-level color is for the list and column layouts
    // and does not reach grid, exactly as the card-level width does not.
    const cardLevel = requireElement<HTMLElement>(
      renderGrid(EVENTS, spanConfig({ day_separator_color: 'rgb(1, 2, 3)' })),
      '.grid-separator-day',
    );

    expect(cardLevel.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(vertical);
  });

  it('hands a color the user chose to the family that owns it, undiluted', () => {
    // The dilution is in the shipped DEFAULT, not in the drawing, which is the whole
    // reason it moved out of `.grid-rules` as an `opacity`. An opacity would have halved
    // this value too, and silently.
    const config = spanConfig();
    config.time_grid = { hour_line_color: 'rgb(9, 8, 7)', slot_minutes: 15 };
    const container = renderGrid(EVENTS, config);
    const rules = requireElement<HTMLElement>(container, '.grid-container');

    expect(rules.style.getPropertyValue('--calendar-card-grid-rule-color')).toBe('rgb(9, 8, 7)');
    expect(rules.style.getPropertyValue('--calendar-card-grid-slot-color')).toBe('rgb(9, 8, 7)');
    // ...and the rule closing the body at `end_time` is one of the hour rules, so it takes
    // the same value rather than a second one.
    expect(
      requireElement<HTMLElement>(container, '.grid-boundary-body-end').style.getPropertyValue(
        '--calendar-card-grid-rule-paint',
      ),
    ).toBe('rgb(9, 8, 7)');
  });

  it('stops day_separator_* tinting the horizontal rules', () => {
    // The reverse direction of the split, and the one a user notices: `day_separator_color`
    // used to paint the hour rules, the rule under the date row and the rule under the
    // all-day band as well as the verticals it names. Reading only the vertical would pass
    // whether or not the other three moved with it, so all four are read from one render
    // and the three horizontals are asserted to have kept their own defaults.
    const config = spanConfig();
    config.time_grid = { day_separator_color: 'rgb(9, 8, 7)' };
    const container = renderGrid(EVENTS, config);
    const paint = (selector: string) =>
      requireElement<HTMLElement>(container, selector).style.getPropertyValue(
        '--calendar-card-grid-rule-paint',
      );

    expect(paint('.grid-separator-day'), 'the option it names must still work').toBe(
      'rgb(9, 8, 7)',
    );
    expect(
      requireElement<HTMLElement>(container, '.grid-container').style.getPropertyValue(
        '--calendar-card-grid-rule-color',
      ),
    ).toBe(ViewConfig.TIME_GRID_DEFAULTS.hour_line_color);
    expect(paint('.grid-boundary-body-end')).toBe(ViewConfig.TIME_GRID_DEFAULTS.hour_line_color);
    expect(paint('.grid-boundary-band-top')).toBe(
      ViewConfig.TIME_GRID_DEFAULTS.day_header_separator_color,
    );
    expect(paint('.grid-boundary-band-bottom')).toBe(
      ViewConfig.TIME_GRID_DEFAULTS.allday_band_line_color,
    );
  });

  it('removes only the vertical rules at day_separator_width: 0', () => {
    // The other half of the reverse check, and the one that used to take the whole grid's
    // ruling with it. Both arms are rendered, because "the verticals are gone" is only
    // evidence if they were there to begin with.
    const on = renderGrid(EVENTS, spanConfig());
    const config = spanConfig();
    config.time_grid = { day_separator_width: '0px' };
    const off = renderGrid(EVENTS, config);

    expect(on.querySelectorAll('.grid-separator').length).toBeGreaterThan(0);
    expect(off.querySelectorAll('.grid-separator')).toHaveLength(0);

    // Every horizontal rule survives, and at the same width it had with the verticals on.
    for (const selector of [
      '.grid-boundary-band-top',
      '.grid-boundary-band-bottom',
      '.grid-boundary-body-end',
      '.grid-rules',
    ]) {
      expect(off.querySelectorAll(selector), `${selector} went with the verticals`).toHaveLength(1);
      expect(requireElement<HTMLElement>(off, selector).style.height).toBe(
        requireElement<HTMLElement>(on, selector).style.height,
      );
    }
  });

  it('lets week and month separators win over day separators', () => {
    const container = renderGrid(
      EVENTS,
      spanConfig({
        day_separator_width: '1px',
        week_separator_width: '3px',
        week_separator_color: 'rgb(4, 5, 6)',
        month_separator_width: '5px',
        month_separator_color: 'rgb(7, 8, 9)',
      }),
    );

    const weekRules = own(container, '.grid-separator-week');
    const monthRules = own(container, '.grid-separator-month');

    expect(weekRules.map((rule) => rule.style.gridColumn)).toEqual(['7', '14']);
    expect(weekRules.map((rule) => rule.style.width)).toEqual(['3px', '3px']);
    expect(
      weekRules.map((rule) => rule.style.getPropertyValue('--calendar-card-grid-rule-paint')),
    ).toEqual(['rgb(4, 5, 6)', 'rgb(4, 5, 6)']);
    expect(monthRules.map((rule) => rule.style.gridColumn)).toEqual(['16']);
    expect(monthRules[0].style.width).toBe('5px');
    expect(monthRules[0].style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(
      'rgb(7, 8, 9)',
    );
    expect(own(container, '.grid-separator-day')).toHaveLength(11);
  });

  it('places separators explicitly without displacing grid rows', () => {
    // `day_spacing` is a grid-divergent default, so the gutter is set in the block. A
    // card-level value would leave the rule centered on grid's own 2px and the assertion
    // would be about a gutter the card never asked for.
    const config = spanConfig();
    config.time_grid = { day_spacing: '20px' };
    const container = renderGrid(EVENTS, config);
    const rules = separators(container);

    expect(rules.length).toBeGreaterThan(0);
    expect(rules[0].style.gridColumn).toBe('3');
    // The hours' piece: EVENTS has all-day events, so the band's piece is in the head.
    expect(rules[0].style.gridRow).toBe('4');
    expect(rules[0].style.marginInlineStart).toBe('calc(-0.5 * (20px + 1px))');
  });

  it('runs the weekend tint from under the date row through the band and the grid', () => {
    const rendered = renderGrid(EVENTS, spanConfig());
    const stripes = own(rendered, '.grid-weekend');
    const bodies = Array.from(rendered.querySelectorAll<HTMLElement>('.grid-day-body'));
    const weekendColumns = bodies
      .map((body, index) => ({ body, index }))
      .filter(({ body }) => body.classList.contains('weekend'))
      .map(({ body }) => body.style.gridColumn);

    // A denominator, because the fixture decides how many weekend days are on screen and
    // an empty selector would otherwise read as a passing "no stripes needed".
    expect(bodies.length, 'no day columns rendered').toBeGreaterThan(0);
    expect(weekendColumns.length, 'fixture spans no weekend').toBeGreaterThan(0);

    // One stripe per RUN of adjacent weekend days, spanning them and the gutter between —
    // a grid area covers the gaps between the tracks it spans, which is what makes the
    // tint continuous instead of two stripes with untinted paper between them.
    //
    // Reconciled against the day bodies that carry the weekend class rather than against a
    // literal, so the fixture decides the answer and the two cannot disagree.
    expect(stripes.map((stripe) => stripe.style.gridColumn)).toEqual([
      `${weekendColumns[0]} / span 2`,
      `${weekendColumns[2]} / span 2`,
    ]);
    expect(weekendColumns).toHaveLength(4);
    // Rows 3 and 4 — the all-day band and the time body. Row 2 is the date row and stays
    // clear. EVENTS has all-day events, so the band's piece of each stripe is in the pinned
    // head and the grid's own is the hours'; a stripe on row 4 with no piece in the head
    // would be the shading stopping at the top of the grid.
    expect(new Set(stripes.map((stripe) => stripe.style.gridRow))).toEqual(new Set(['4']));
    expect(
      Array.from(rendered.querySelectorAll<HTMLElement>('.grid-allday-row > .grid-weekend')).map(
        (stripe) => `${stripe.style.gridColumn} | ${stripe.style.gridRow}`,
      ),
    ).toEqual(stripes.map((stripe) => `${stripe.style.gridColumn} | 3`));
  });

  it('bleeds the tint across the gutter only BETWEEN two weekend days', () => {
    // Solved from adjacency rather than from Saturday and Sunday, so every weekend has to
    // come out right — and most of the cases below cannot be produced by the default at
    // all. CLDR gives Israel, and with no country set the `ar` and `he` languages, a
    // Friday-Saturday weekend, whose interior boundary is a day earlier; Afghanistan a
    // Thursday-Friday one, earlier still; and India, or `hi` with no country set, a single
    // weekend day, which has no interior boundary and must stay one column wide.
    //
    // Read as the whole stripe list per home, not as a spot check: the failure this
    // guards against is a stripe ARRIVING at the wrong boundary as much as one going
    // missing, and a `toContain` cannot see the first.
    const stripesFor = (language?: string, country?: string) => {
      const hass = language
        ? ({ locale: { language }, config: { country: country ?? null } } as unknown as Types.Hass)
        : null;
      const container = renderGrid(EVENTS, spanConfig({ days_to_show: 8 }), hass);
      const weekendDays = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body'))
        .filter((body) => body.classList.contains('weekend'))
        .map((body) => body.style.gridColumn);

      return {
        weekendDays,
        stripes: own(container, '.grid-weekend').map((stripe) => stripe.style.gridColumn),
      };
    };

    // The window opens Wed 17 June 2026 and runs eight days to Wed 24, so the hour axis
    // aside, Thu 18 is column 3, Fri 19 is column 4, Sat 20 is column 5 and Sun 21 is
    // column 6.
    const sunday = stripesFor('en');

    expect(sunday.weekendDays, 'fixture spans no weekend').toEqual(['5', '6']);
    expect(sunday.stripes).toEqual(['5 / span 2']);

    // Friday and Saturday, so the pair is one column earlier and Sunday is a weekday. A
    // stripe at the Saturday-Sunday boundary here would be the hardcoded answer showing
    // through, and a two-column span starting at 5 would be the run built from the wrong
    // pair.
    const friday = stripesFor('ar');

    expect(friday.weekendDays).toEqual(['4', '5']);
    expect(friday.stripes).toEqual(['4 / span 2']);

    // A single weekend day has no interior boundary, so nothing may span. This is the case
    // a Saturday-and-Sunday assumption gets wrong most loudly, by tinting a Monday.
    const single = stripesFor('hi');

    expect(single.weekendDays).toEqual(['6']);
    expect(single.stripes).toEqual(['6 / span 1']);

    // The country decides wherever it is set, in both directions: Israel shades Friday and
    // Saturday in an English Home Assistant, which alone answers like `sunday` above, and
    // Morocco shades Saturday and Sunday in an Arabic one, which alone answers like
    // `friday`. The stripes are a call site of their own, so the day-body classes passing
    // in another test does not cover them.
    expect(stripesFor('en', 'IL')).toEqual(friday);
    expect(stripesFor('ar', 'MA')).toEqual(sunday);

    // Thursday and Friday, which no language reaches.
    const thursday = stripesFor('fa', 'AF');

    expect(thursday.weekendDays).toEqual(['3', '4']);
    expect(thursday.stripes).toEqual(['3 / span 2']);
  });

  it('does not bleed off the end of a window that splits the weekend', () => {
    // A card ending on Saturday has no Sunday to bleed into. Spanning is what makes this
    // safe by construction rather than by a rule about which side to bleed on — a grid
    // area cannot extend past the tracks it names — so what this pins is that the run
    // stops at one column rather than reaching for a track that is not there.
    const container = renderGrid(EVENTS, spanConfig({ start_date: '2026-06-15', days_to_show: 6 }));
    const bodies = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body'));
    const stripes = own(container, '.grid-weekend');

    // Mon 15 to Sat 20: the last column is the Saturday and the Sunday is outside.
    expect(bodies).toHaveLength(6);
    expect(bodies[5].classList.contains('weekend'), 'fixture does not end on a weekend').toBe(true);
    expect(stripes.map((stripe) => stripe.style.gridColumn)).toEqual(['7 / span 1']);

    // ...and the opposite split, so the claim is about runs and not about the right edge:
    // a window OPENING on a Sunday must not reach back for the Saturday before it.
    const opens = renderGrid(EVENTS, spanConfig({ start_date: '2026-06-21', days_to_show: 4 }));
    const opening = Array.from(opens.querySelectorAll<HTMLElement>('.grid-day-body'));

    expect(opening[0].classList.contains('weekend'), 'fixture does not open on a weekend').toBe(
      true,
    );
    expect(own(opens, '.grid-weekend').map((stripe) => stripe.style.gridColumn)).toEqual([
      '2 / span 1',
    ]);
  });

  it('joins two weekend days only when they are adjacent DATES, not just columns', () => {
    // Column adjacency is not date adjacency, and treating it as such would bleed a tint
    // across a gutter six days wide. `show_empty_days: false` drops every event-free day,
    // so a Sunday and the following Saturday can end up as neighboring columns.
    const config = spanConfig({ days_to_show: 11 });
    config.time_grid = { show_empty_days: false } as Types.TimeGridOverrides;

    const container = renderGrid(
      [
        allDay('2026-06-21', '2026-06-22', 'Sunday thing'),
        allDay('2026-06-27', '2026-06-28', 'Saturday thing'),
      ],
      config,
    );
    const bodies = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body'));
    const stripes = own(container, '.grid-weekend');

    // Two columns, both weekend days, adjacent as columns and six days apart as dates.
    expect(bodies, 'the fixture did not collapse to two columns').toHaveLength(2);
    expect(bodies.every((body) => body.classList.contains('weekend'))).toBe(true);
    expect(stripes.map((stripe) => stripe.style.gridColumn)).toEqual(['2 / span 1', '3 / span 1']);
  });

  it('tints the weekend columns by default, and paints nothing when switched off', () => {
    const container = requireElement<HTMLElement>(
      renderGrid(EVENTS, spanConfig()),
      '.grid-container',
    );

    expect(container.style.getPropertyValue('--calendar-card-grid-weekend')).toBe(
      'color-mix(in srgb, var(--primary-text-color) 4%, transparent)',
    );
    expect(
      renderGrid(EVENTS, spanConfig()).querySelectorAll('.grid-weekend').length,
    ).toBeGreaterThan(0);

    // Two off spellings, both of which a user reaches for, and neither of which should
    // write a property: an unset property lets the stylesheet's own `transparent`
    // fallback stand, where writing `transparent` would override it with a no-op.
    for (const off of ['transparent', 'none', '  ']) {
      const config = spanConfig();
      config.time_grid = { weekend_background_color: off };

      const rendered = renderGrid(EVENTS, config);

      expect(
        requireElement<HTMLElement>(rendered, '.grid-container').style.getPropertyValue(
          '--calendar-card-grid-weekend',
        ),
        `"${off}" must paint nothing`,
      ).toBe('');
      // ...and no stripe elements either, rather than a page of transparent divs.
      expect(rendered.querySelectorAll('.grid-weekend')).toHaveLength(0);
    }

    // ...and a value that does paint is written through unchanged.
    const custom = spanConfig();
    custom.time_grid = { weekend_background_color: 'rgb(1, 2, 3)' };

    expect(
      requireElement<HTMLElement>(
        renderGrid(EVENTS, custom),
        '.grid-container',
      ).style.getPropertyValue('--calendar-card-grid-weekend'),
    ).toBe('rgb(1, 2, 3)');
  });

  describe("today's tint", () => {
    function todayConfig(tint?: string, overrides: Partial<Types.Config> = {}): Types.Config {
      const config = spanConfig({ start_date: '2026-06-15', ...overrides });
      if (tint !== undefined) {
        config.time_grid = { today_background_color: tint };
      }
      return config;
    }

    function columnsOf(container: ParentNode, selector: string): string[] {
      return own(container, selector).map((stripe) => stripe.style.gridColumn);
    }

    function todayBodyColumn(container: ParentNode): string {
      const bodies = Array.from(container.querySelectorAll<HTMLElement>('.grid-day-body.today'));
      expect(bodies, 'the window does not show today').toHaveLength(1);
      return bodies[0].style.gridColumn;
    }

    it('is off by default, and off renders exactly the markup an unset option does', () => {
      const unset = renderGrid(EVENTS, todayConfig());

      expect(columnsOf(unset, '.grid-today')).toEqual([]);
      expect(
        requireElement<HTMLElement>(unset, '.grid-container').style.getPropertyValue(
          '--calendar-card-grid-today',
        ),
      ).toBe('');
      // The weekend tint is untouched: Mon 15 to Mon 29, so both weekends whole.
      expect(columnsOf(unset, '.grid-weekend')).toEqual(['7 / span 2', '14 / span 2']);
      expect(ViewConfig.TIME_GRID_DEFAULTS.today_background_color).toBe('transparent');

      // Every off spelling renders the very markup the unset default does, so none of them
      // emits a stripe, a property or a stray binding. That this markup is also what the card
      // drew before the option existed was measured against the previous build, not here.
      for (const off of ['transparent', 'none', '  ']) {
        expect(renderGrid(EVENTS, todayConfig(off)).innerHTML, `"${off}" must paint nothing`).toBe(
          unset.innerHTML,
        );
      }
    });

    it("runs down today's column from under the date row, beneath the rules", () => {
      const rendered = renderGrid(EVENTS, todayConfig('rgb(1, 2, 3)'));
      const container = requireElement<HTMLElement>(rendered, '.grid-container');
      const stripe = requireElement<HTMLElement>(rendered, '.grid-container > .grid-today');

      expect(container.style.getPropertyValue('--calendar-card-grid-today')).toBe('rgb(1, 2, 3)');
      // Wed 17 is today, the third day from Mon 15, so column 4 after the hour axis.
      expect(todayBodyColumn(rendered)).toBe('4');
      expect(columnsOf(rendered, '.grid-today')).toEqual(['4 / span 1']);
      // The weekend stripe's rows: the all-day band and the hours, not the date row. EVENTS
      // has all-day events, so the band's piece is in the pinned head.
      expect(stripe.style.gridRow).toBe('4');
      expect(
        requireElement<HTMLElement>(rendered, '.grid-allday-row > .grid-today').style.gridRow,
      ).toBe('3');
      expect(stripe.getAttribute('aria-hidden')).toBe('true');
      // A weekday today leaves the weekend's runs alone.
      expect(columnsOf(rendered, '.grid-weekend')).toEqual(['7 / span 2', '14 / span 2']);

      // Plain grid items paint in DOM order, so the stripe has to come before the hour
      // rules to lie under them, as the weekend stripes do.
      const order = Array.from(container.children);
      const rules = requireElement(container, '.grid-rules');
      expect(order.indexOf(stripe)).toBeLessThan(order.indexOf(rules));
      for (const weekend of own(container, '.grid-weekend')) {
        expect(order.indexOf(weekend)).toBeLessThan(order.indexOf(stripe));
      }
    });

    it('replaces the weekend tint on a weekend today rather than stacking on it', () => {
      // Saturday 20 and Sunday 21 are columns 7 and 8. Today leaves its weekend run, so the
      // other half of the weekend keeps a stripe of its own, one column wide, and the gutter
      // between them stays clear as it does beside a weekday.
      vi.setSystemTime(new Date('2026-06-20T12:00:00Z'));
      const saturday = renderGrid(EVENTS, todayConfig('rgb(1, 2, 3)'));

      expect(todayBodyColumn(saturday)).toBe('7');
      expect(columnsOf(saturday, '.grid-today')).toEqual(['7 / span 1']);
      expect(columnsOf(saturday, '.grid-weekend')).toEqual(['8 / span 1', '14 / span 2']);
      // The day keeps its weekend class for card-mod rules; only the paint changes.
      expect(requireElement(saturday, '.grid-day-body.today').classList.contains('weekend')).toBe(
        true,
      );

      vi.setSystemTime(new Date('2026-06-21T12:00:00Z'));
      const sunday = renderGrid(EVENTS, todayConfig('rgb(1, 2, 3)'));

      expect(columnsOf(sunday, '.grid-today')).toEqual(['8 / span 1']);
      expect(columnsOf(sunday, '.grid-weekend')).toEqual(['7 / span 1', '14 / span 2']);

      // Off, a weekend today is shaded as the weekend it is, in one run.
      expect(columnsOf(renderGrid(EVENTS, todayConfig()), '.grid-weekend')).toEqual([
        '7 / span 2',
        '14 / span 2',
      ]);

      // With the weekend tint off, today's still paints, and nothing else does.
      const alone = todayConfig();
      alone.time_grid = {
        weekend_background_color: 'transparent',
        today_background_color: 'rgb(1, 2, 3)',
      };
      const onlyToday = renderGrid(EVENTS, alone);

      expect(columnsOf(onlyToday, '.grid-today')).toEqual(['8 / span 1']);
      expect(columnsOf(onlyToday, '.grid-weekend')).toEqual([]);
    });

    it('follows the clock, so the stripe moves to the next column at midnight', () => {
      const config = todayConfig('rgb(1, 2, 3)');

      expect(columnsOf(renderGrid(EVENTS, config), '.grid-today')).toEqual(['4 / span 1']);

      vi.setSystemTime(new Date('2026-06-18T00:00:01Z'));
      const next = renderGrid(EVENTS, config);

      expect(columnsOf(next, '.grid-today')).toEqual(['5 / span 1']);
      expect(todayBodyColumn(next)).toBe('5');
    });

    it('draws no stripe for a window that does not show today', () => {
      const later = renderGrid(EVENTS, todayConfig('rgb(1, 2, 3)', { start_date: '2026-06-22' }));

      expect(later.querySelectorAll('.grid-day-body.today')).toHaveLength(0);
      expect(columnsOf(later, '.grid-today')).toEqual([]);
      // ...and the weekend runs are built as though the option were off.
      expect(columnsOf(later, '.grid-weekend')).toEqual(
        columnsOf(
          renderGrid(EVENTS, todayConfig(undefined, { start_date: '2026-06-22' })),
          '.grid-weekend',
        ),
      );
    });
  });

  it('starts from a gutter the day rule exactly fills', () => {
    // 1px of rule in 1px of gutter. Centered on the boundary at -0.5 * (gap + width), so
    // the rule's trailing edge IS the boundary and its leading edge is where the previous
    // column ended — it fills the gap and overhangs neither side. Read as three numbers
    // that have to agree, because the centering is arithmetic on both of them and an
    // assertion on either alone cannot see the other move.
    //
    // The rule paints at z-index 1, above the day bodies, so an overhang would cover
    // whatever is flush against a column edge — but nothing is: the event gap insets
    // every block 1px inside its own column. Straddling needs a rule WIDER than the
    // gutter, which is what `0px` gives.
    const container = renderGrid(EVENTS, spanConfig());
    const rule = separators(container)[0];

    expect({
      gutter: requireElement<HTMLElement>(container, '.grid-container').style.columnGap,
      width: rule.style.width,
      offset: rule.style.marginInlineStart,
    }).toEqual({
      gutter: '1px',
      width: '1px',
      offset: 'calc(-0.5 * (1px + 1px))',
    });

    // Card-level spacing belongs to the list and column layouts and does not reach grid.
    const cardLevel = renderGrid(EVENTS, spanConfig({ day_spacing: '40px' }));

    expect(requireElement<HTMLElement>(cardLevel, '.grid-container').style.columnGap).toBe('1px');
  });

  it('runs every separator family through the band and the time body', () => {
    const container = renderGrid(
      EVENTS,
      spanConfig({ week_separator_width: '3px', month_separator_width: '5px' }),
    );

    // Rows 3 and 4, so a day column is ruled from under its date to the foot of the axis:
    // the band's piece in the pinned head, the hours' in the grid.
    // The label rows above stay clear. All three families move together: a week boundary
    // that stopped at the band while a day boundary crossed it would draw the *larger*
    // boundary as the shorter line.
    for (const kind of ['day', 'week', 'month'] as const) {
      expect(
        requireElement<HTMLElement>(container, `.grid-allday-row > .grid-separator-${kind}`).style
          .gridRow,
        `${kind} rule in the band`,
      ).toBe('3');
      expect(
        requireElement<HTMLElement>(container, `.grid-container > .grid-separator-${kind}`).style
          .gridRow,
        `${kind} rule in the hours`,
      ).toBe('4');
    }
  });

  it('lets the day rules cross a spanning banner, which paints over them', () => {
    // The inverse of what this asserted before v5.1. The rules now run through the band,
    // and what keeps a multi-day banner from reading as chopped into days is the painting
    // order rather than the row span — `tests/stylesheet.test.ts` pins that ladder, since
    // happy-dom applies no stylesheet here. Both halves are needed: this proves they
    // overlap, that one proves the overlap is safe.
    const container = renderGrid(
      [allDay('2026-06-17', '2026-06-20', 'Conference')],
      spanConfig({ days_to_show: 3 }),
    );
    const banner = requireElement<HTMLElement>(container, '.grid-banner');
    const rules = own(container, '.grid-allday-row > .grid-separator');

    expect(banner.style.gridColumn).toBe('2 / span 3');
    expect(banner.style.gridRow).toBe('1');
    expect(rules.length, 'no rules to cross the banner').toBeGreaterThan(0);
    // The band's pieces, beside the band in the head and so under the same banner.
    expect(banner.closest('.grid-allday-row')).toBe(rules[0].parentElement);
    for (const rule of rules) {
      expect(rule.style.gridRow).toBe('3');
    }
  });

  it('starts the band rules where the hour rules start, not at the card edge', () => {
    // Two earlier answers were wrong in opposite directions. `1 / -1` carries a rule
    // across the hour axis, where macOS Calendar has none; canceling the card's inset
    // on top of that ran both rules out to the card's own edges and made the grid read
    // as framed by the card rather than ruled inside it.
    //
    // Reconciled against `renderRules` rather than asserted alone, because "where the
    // hour rules start" is the claim and a literal repeated in two files is a literal
    // that drifts in one of them. `.grid-rules` spans `2 / span columnCount`, which
    // ends on the same line as `-1`, so both must begin at track 2.
    const container = renderGrid(EVENTS, spanConfig());
    const top = requireElement<HTMLElement>(container, '.grid-boundary-band-top');
    const bottom = requireElement<HTMLElement>(container, '.grid-boundary-band-bottom');
    const hourly = requireElement<HTMLElement>(container, '.grid-rules');
    const days = container.querySelectorAll('.grid-day-body').length;

    expect(days, 'no day columns rendered').toBeGreaterThan(0);
    expect(hourly.style.gridColumn).toBe(`2 / span ${days}`);
    expect(top.style.gridColumn).toBe('2 / -1');
    expect(bottom.style.gridColumn).toBe('2 / -1');
  });

  it('frames the all-day band with one unbroken rule above and a heavier one below', () => {
    const container = renderGrid(EVENTS, spanConfig());
    const top = requireElement<HTMLElement>(container, '.grid-boundary-band-top');
    const bottom = requireElement<HTMLElement>(container, '.grid-boundary-band-bottom');

    expect(top.style.gridRow).toBe('3');
    // The lower rule grows UP into the band rather than down into the time body, where
    // it bled into the first events of the day and sat on the body's own first hour
    // rule. The end of row 3 puts it inside the band's bottom padding, which is sized
    // from the frame so the banners clear it by the same 2px they clear the upper rule.
    expect(bottom.style.gridRow).toBe('3');
    expect(top.style.alignSelf).toBe('start');
    expect(bottom.style.alignSelf).toBe('end');

    // One option each, taken from the tables rather than from literals. They used to be
    // one option — `day_separator_*`, the lower rule as twice its width — which is what
    // made three visually distinct rules impossible to configure apart. The shipped
    // widths are unchanged: 1px above and 2px below, exactly what the old derivation
    // produced, because splitting them was a change of which key controls what.
    expect(top.style.height).toBe(ViewConfig.TIME_GRID_DEFAULTS.day_header_separator_width);
    expect(bottom.style.height).toBe(ViewConfig.TIME_GRID_DEFAULTS.allday_band_line_width);
    expect({ top: top.style.height, bottom: bottom.style.height }).toEqual({
      top: '1px',
      bottom: '2px',
    });
    expect(top.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(
      ViewConfig.TIME_GRID_DEFAULTS.day_header_separator_color,
    );
    expect(bottom.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(
      ViewConfig.TIME_GRID_DEFAULTS.allday_band_line_color,
    );
  });

  it('lets the two band rules be set, and removed, apart', () => {
    // The point of the split, so both directions are exercised on one render: the upper
    // rule takes `day_header_separator_*`, the lower `allday_band_line_*`, and neither
    // moves when the other does.
    const apart = spanConfig();
    apart.time_grid = {
      day_header_separator_width: '4px',
      day_header_separator_color: 'rgb(1, 2, 3)',
      allday_band_line_width: '7px',
      allday_band_line_color: 'rgb(4, 5, 6)',
    };
    const container = renderGrid(EVENTS, apart);
    const top = requireElement<HTMLElement>(container, '.grid-boundary-band-top');
    const bottom = requireElement<HTMLElement>(container, '.grid-boundary-band-bottom');

    expect({
      topWidth: top.style.height,
      topPaint: top.style.getPropertyValue('--calendar-card-grid-rule-paint'),
      bottomWidth: bottom.style.height,
      bottomPaint: bottom.style.getPropertyValue('--calendar-card-grid-rule-paint'),
    }).toEqual({
      topWidth: '4px',
      topPaint: 'rgb(1, 2, 3)',
      bottomWidth: '7px',
      bottomPaint: 'rgb(4, 5, 6)',
    });

    // And removing one leaves the other, which is the thing a single shared `framed` flag
    // could not express: with one option, zeroing it took both rules.
    const topOff = spanConfig();
    topOff.time_grid = { day_header_separator_width: '0px' };
    const bottomOff = spanConfig();
    bottomOff.time_grid = { allday_band_line_width: '0px' };

    expect(renderGrid(EVENTS, topOff).querySelectorAll('.grid-boundary-band-top')).toHaveLength(0);
    expect(renderGrid(EVENTS, topOff).querySelectorAll('.grid-boundary-band-bottom')).toHaveLength(
      1,
    );
    expect(renderGrid(EVENTS, bottomOff).querySelectorAll('.grid-boundary-band-top')).toHaveLength(
      1,
    );
    expect(
      renderGrid(EVENTS, bottomOff).querySelectorAll('.grid-boundary-band-bottom'),
    ).toHaveLength(0);
  });

  it('sizes the band padding from the two rules the banners have to clear', () => {
    // The band's padding is composed in the stylesheet from custom properties, so the
    // write and the read are in different files and nothing else reconciles them:
    // deleting this write left the whole suite green while the padding silently fell back
    // to a bare 2px and the rules started cutting across the first and last banner.
    //
    // One property per edge, because the two rules are separate options now — a single
    // width doubled for the lower edge was right only while the lower rule was twice the
    // upper. Read against the widths the rules are actually drawn at rather than against
    // literals, and at four combinations, because the whole point is that the evenness
    // survives widths the user picked independently.
    for (const [top, bottom] of [
      ['1px', '2px'],
      ['3px', '1px'],
      ['0px', '5px'],
      ['4px', '0px'],
    ]) {
      const config = spanConfig();
      config.time_grid = { day_header_separator_width: top, allday_band_line_width: bottom };
      const container = requireElement<HTMLElement>(renderGrid(EVENTS, config), '.grid-container');

      expect({
        top: container.style.getPropertyValue('--calendar-card-grid-band-top-width'),
        bottom: container.style.getPropertyValue('--calendar-card-grid-band-bottom-width'),
      }).toEqual({ top, bottom });
    }

    // The default arm, taken from the tables rather than restated, so a change to either
    // shipped width cannot leave this asserting a number the card no longer draws.
    const plain = requireElement<HTMLElement>(renderGrid(EVENTS, spanConfig()), '.grid-container');

    expect({
      top: plain.style.getPropertyValue('--calendar-card-grid-band-top-width'),
      bottom: plain.style.getPropertyValue('--calendar-card-grid-band-bottom-width'),
    }).toEqual({
      top: ViewConfig.TIME_GRID_DEFAULTS.day_header_separator_width,
      bottom: ViewConfig.TIME_GRID_DEFAULTS.allday_band_line_width,
    });
    // ...and the rules are drawn at those widths, which is what makes the padding the
    // right amount of clearance rather than a coincidence.
    const drawn = renderGrid(EVENTS, spanConfig());

    expect({
      top: requireElement<HTMLElement>(drawn, '.grid-boundary-band-top').style.height,
      bottom: requireElement<HTMLElement>(drawn, '.grid-boundary-band-bottom').style.height,
    }).toEqual({
      top: ViewConfig.TIME_GRID_DEFAULTS.day_header_separator_width,
      bottom: ViewConfig.TIME_GRID_DEFAULTS.allday_band_line_width,
    });
  });

  it('writes the hour rule width where the stylesheet reads it', () => {
    // `hour_line_width` reaches CSS as a custom property on the container and nowhere
    // else — the stylesheet deliberately declares no default for it, so dropping this
    // write leaves the gradients, the closing rule and the block clearance all reading an
    // undefined property. Both arms rendered, because a value matching the default proves
    // nothing on its own.
    const plain = requireElement<HTMLElement>(renderGrid(EVENTS, spanConfig()), '.grid-container');

    expect(plain.style.getPropertyValue('--calendar-card-grid-rule-width')).toBe(
      ViewConfig.TIME_GRID_DEFAULTS.hour_line_width,
    );

    const thick = spanConfig();
    thick.time_grid = { hour_line_width: '3px' };

    expect(
      requireElement<HTMLElement>(
        renderGrid(EVENTS, thick),
        '.grid-container',
      ).style.getPropertyValue('--calendar-card-grid-rule-width'),
    ).toBe('3px');
  });

  it('draws only the heavier rule when there is no all-day band to close', () => {
    // Row 3 collapses to nothing without banners, so both rules would land on the same
    // line — a hairline stacked under a heavier one, which reads as a smudge.
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')], spanConfig());

    expect(container.querySelectorAll('.grid-banner')).toHaveLength(0);
    expect(container.querySelectorAll('.grid-boundary-band-top')).toHaveLength(0);
    expect(container.querySelectorAll('.grid-boundary-band-bottom')).toHaveLength(1);

    // ...and with no band there is nothing to grow up into, so the rule hangs from the top
    // of the empty band row into the top of the time body rather than overflowing into the
    // day headers: the pixels a rule at the top of row 4 would draw, kept in the band's box,
    // which then stays with the headers while the hours scroll. The negative margin as deep as
    // the rule is what keeps the empty row at no height. Which edge it takes is the band's
    // presence, not a constant — the half a single-fixture test cannot see, so the framed
    // card above asserts the other value.
    const alone = requireElement<HTMLElement>(
      container,
      '.grid-allday-row > .grid-boundary-band-bottom',
    );

    expect(alone.style.gridRow).toBe('3');
    expect(alone.style.alignSelf).toBe('start');
    expect(alone.style.getPropertyValue('margin-block-end')).toBe(
      `calc(-1 * ${alone.style.height})`,
    );
    // A band has no overhang to cancel.
    const framed = requireElement<HTMLElement>(
      renderGrid(EVENTS, spanConfig()),
      '.grid-allday-row > .grid-boundary-band-bottom',
    );
    expect(framed.style.getPropertyValue('margin-block-end')).toBe('');
  });
});

describe('the head pinned over the hours (D54)', () => {
  // Under a card_height, a card_max_height or a max_height the whole grid scrolled, and the
  // dates and the all-day band scrolled away with the hours. The rows above the hours are two
  // boxes now, `.grid-head` with the dates and `.grid-allday-row` with the band, which the
  // stylesheet pins while the card marks them (see `tests/stylesheet.test.ts` and
  // `tests/pinned-rows.test.ts`): both while they fit, the head alone where the band would take
  // too much. What this pins is which element is in which: everything a scrolled card has to keep
  // in sight, and nothing that has to scroll under it.
  function config(overrides: Partial<Types.Config> = {}): Types.Config {
    const built = buildConfig({
      view: 'grid',
      days_to_show: 15,
      show_week_numbers: 'iso',
      week_separator_width: '3px',
      ...overrides,
    });
    built.time_grid = { today_background_color: 'rgb(1, 2, 3)' };
    return built;
  }

  const classes = (elements: Iterable<Element>) =>
    [...new Set(Array.from(elements, (element) => element.classList[0]))].sort();
  const placement = (element: HTMLElement) => `${element.className} | ${element.style.gridColumn}`;

  it('holds the week numbers and the day headers in the head, the band and its rules beside it, and no hour', () => {
    const rendered = renderGrid(EVENTS, config());
    const grid = requireElement<HTMLElement>(rendered, '.grid-container');
    const head = requireElement<HTMLElement>(rendered, '.grid-head');
    const band = requireElement<HTMLElement>(rendered, '.grid-allday-row');

    expect(head.parentElement).toBe(grid);
    expect(band.parentElement).toBe(grid);
    expect(rendered.querySelectorAll('.grid-head')).toHaveLength(1);
    expect(rendered.querySelectorAll('.grid-allday-row')).toHaveLength(1);
    // The head first, so the keyboard meets the dates before the banners, as it always did.
    expect(head.nextElementSibling).toBe(band);
    // Placed by the stylesheet, which happy-dom does not apply, so nothing inline to drift.
    expect(head.getAttribute('style')).toBeNull();
    expect(band.getAttribute('style')).toBeNull();
    expect(classes(head.children)).toEqual(['column-week-number', 'grid-day-header']);
    expect(classes(band.children)).toEqual([
      'grid-allday-band',
      'grid-boundary',
      'grid-separator',
      'grid-today',
      'grid-weekend',
    ]);
    // Every one of each, not just one.
    for (const [box, selector] of [
      [head, '.column-week-number'],
      [head, '.grid-day-header'],
      [band, '.grid-allday-band'],
    ] as const) {
      expect(rendered.querySelectorAll(selector).length, selector).toBeGreaterThan(0);
      expect(box.querySelectorAll(`:scope > ${selector}`).length, selector).toBe(
        rendered.querySelectorAll(selector).length,
      );
    }
    expect(
      Array.from(band.querySelectorAll(':scope > .grid-boundary'), (rule) => rule.classList[1]),
    ).toEqual(['grid-boundary-band-top', 'grid-boundary-band-bottom']);

    // What scrolls under them stays out of both.
    expect(
      classes(Array.from(grid.children).filter((child) => child !== head && child !== band)),
    ).toEqual([
      'grid-axis',
      'grid-boundary',
      'grid-day-body',
      'grid-now-pill-track',
      'grid-now-rail',
      'grid-rules',
      'grid-separator',
      'grid-today',
      'grid-weekend',
    ]);
    for (const box of [head, band]) {
      expect(
        box.querySelector(
          '.grid-day-body, .grid-axis, .grid-rules, .grid-now-line, .grid-now-pill-track',
        ),
      ).toBeNull();
    }
  });

  it("splits each tint and day rule into the band's piece beside the head and the hours' below", () => {
    const rendered = renderGrid(EVENTS, config());
    const inBand = Array.from(
      rendered.querySelectorAll<HTMLElement>(
        '.grid-allday-row > :is(.grid-weekend, .grid-today, .grid-separator)',
      ),
    );
    const below = Array.from(
      rendered.querySelectorAll<HTMLElement>(
        '.grid-container > :is(.grid-weekend, .grid-today, .grid-separator)',
      ),
    );

    // Week, day and both tints, so every family is in the denominator.
    expect(classes(below)).toEqual(['grid-separator', 'grid-today', 'grid-weekend']);
    expect(below.some((rule) => rule.classList.contains('grid-separator-week'))).toBe(true);
    // One piece in the band for every piece in the hours, on the same tracks.
    expect(inBand.map(placement)).toEqual(below.map(placement));
    expect(new Set(inBand.map((piece) => piece.style.gridRow))).toEqual(new Set(['3']));
    expect(new Set(below.map((piece) => piece.style.gridRow))).toEqual(new Set(['4']));
  });

  it("keeps one piece spanning both rows while there is no band, and the rule in the band's box", () => {
    const rendered = renderGrid([timed(17, '09:00', '10:00', 'Standup')], config());
    const band = requireElement<HTMLElement>(rendered, '.grid-allday-row');

    expect(rendered.querySelector('.grid-allday-band')).toBeNull();
    expect(
      rendered.querySelector(
        ':is(.grid-head, .grid-allday-row) > :is(.grid-weekend, .grid-today, .grid-separator)',
      ),
    ).toBeNull();
    const below = Array.from(
      rendered.querySelectorAll<HTMLElement>(
        '.grid-container > :is(.grid-weekend, .grid-today, .grid-separator)',
      ),
    );
    expect(below.length).toBeGreaterThan(0);
    expect(new Set(below.map((piece) => piece.style.gridRow))).toEqual(new Set(['3 / span 2']));
    // The rule under the headers, which the card pins with them while there is no band.
    expect(classes(band.querySelectorAll(':scope > .grid-boundary-band-bottom'))).toEqual([
      'grid-boundary',
    ]);
  });
});

describe('the now line (#325)', () => {
  // FROZEN_NOW is 2026-06-17T10:00Z. The fixture window opens that day, so today is the
  // first column.
  it('draws exactly one line, in today only', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const lines = container.querySelectorAll('.grid-now-line');

    expect(lines).toHaveLength(1);
    expect(lines[0].closest('.grid-day-body')?.classList.contains('today')).toBe(true);
  });

  it('positions the line as a percentage, like the events', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);

    // Same arithmetic as a block starting at the same instant — which is the point. A line
    // placed one way and the blocks another sit an hour apart on a DST day; see
    // `grid-geometry.dst.test.ts`.
    expect(container.querySelector<HTMLElement>('.grid-now-line')!.style.top).toMatch(/%$/);
  });

  it('draws no line when it is switched off', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { show_now_line: false } }),
    );

    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(0);
  });

  it('draws no line when the current time is outside the band', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '14:00', end_time: '18:00' },
      }),
    );

    expect(container.querySelectorAll('.grid-now-line')).toHaveLength(0);
    expect(container.querySelectorAll('.grid-now-dot')).toHaveLength(0);
  });

  it('moves only when the minute changes, on the same nodes', () => {
    // Every Home Assistant state change re-renders the card, several times a second on a
    // busy instance. An unrounded position changed on each of those renders and rewrote the
    // line's and the dot's style every time: about 150 times a minute each, measured live in
    // Chromium, against 1 each once rounded. That count needs a real browser — happy-dom
    // records a mutation for every style write, changed or not, and Lit's styleMap writes
    // every property on each render — so this pins what decides it: the value written, and
    // that the card keeps the same two nodes rather than replacing them. The window opens the day
    // before, since today first starts its line at the now pill and draws no dot.
    const config = buildConfig({ view: 'grid', days_to_show: 3, start_date: '2026-06-16' });
    const effective = ViewConfig.resolveEffectiveConfig(config, 'grid');
    const days = EventUtils.groupEventsByDay([], config, false, 'en', 'grid');
    const container = document.createElement('div');
    const renderAt = (iso: string) => {
      litRender(
        Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, new Date(iso)),
        container,
      );
      return [
        container.querySelector<HTMLElement>('.grid-now-line')!,
        container.querySelector<HTMLElement>('.grid-now-dot')!,
      ] as const;
    };

    const [line, dot] = renderAt('2026-06-17T10:00:05.000Z');
    const top = line.style.top;
    expect(dot.style.top).toBe(top);

    const [sameLine, sameDot] = renderAt('2026-06-17T10:00:59.999Z');
    expect(sameLine).toBe(line);
    expect(sameDot).toBe(dot);
    expect(line.style.top).toBe(top);

    renderAt('2026-06-17T10:01:00.000Z');
    expect(line.style.top).not.toBe(top);
    expect(dot.style.top).toBe(line.style.top);
  });

  it('puts the line before the blocks and the dot after them', () => {
    // Paint order is document order for positioned boxes without a z-index, so this order is
    // what puts the line beneath the blocks — a line over a block at text height read as a
    // strikethrough — while the dot, which carries a z-index of its own, stays above. Today is
    // the second day, since a first day that is today starts its line at the pill, dotless.
    const body = renderGrid(
      [timed(17, '09:30', '11:00', 'Quarterly review')],
      buildConfig({ view: 'grid', days_to_show: 3, start_date: '2026-06-16' }),
    ).querySelector('.grid-day-body.today')!;
    const children = [...body.children].map((child) => [...child.classList].join(' '));

    expect(children).toEqual([
      'grid-now-line',
      'grid-day-plane grid-day-plane-now',
      'grid-now-dot',
    ]);
    const line = body.querySelector<HTMLElement>('.grid-now-line')!;
    const dot = body.querySelector<HTMLElement>('.grid-now-dot')!;
    expect(dot.style.top).toBe(line.style.top);
    expect(dot.getAttribute('aria-hidden')).toBe('true');
  });

  // The line beneath the blocks shows only where no block is. The block under way draws it
  // again as its own background, over its fill and under its text, which keeps every block one
  // piece in the paint order. See `.grid-event-now` in the stylesheet.
  describe('drawn again inside the block under way', () => {
    const property = (element: Element | null | undefined, name: string) =>
      (element as HTMLElement | null | undefined)?.style.getPropertyValue(name) ?? '';
    // Any block under way in the plane: its own, or the new event the card is adding, which
    // sits in an element of its own there (`.grid-new-event`).
    const COPY = '.grid-day-plane-now .grid-event-now';
    // The stylesheet without its comments and with its whitespace collapsed, so a rule is
    // found by its whole selector list and a declaration matched whatever Prettier did to it.
    const CSS = cardStyles.cssText
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')');
    const ruleBody = (selectorList: string) => {
      const escaped = selectorList.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[{}])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(CSS)?.[1] ?? '';
    };
    const declared = (selectorList: string, name: string) =>
      new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`).exec(ruleBody(selectorList))?.[1].trim() ?? '';
    const swap = (text: string, from: string, to: string) => text.split(from).join(to);

    it('gives today a plane carrying the line position, and the block under way its top', () => {
      // FROZEN_NOW is 10:00 on the 17th. Review and Interview are under way; Standup ended
      // just before, close enough that the 14px floor draws it across the line; Check-in ends
      // exactly now, the boundary a test in percentages got wrong for some times; and Retro
      // has not begun. Only a block whose own time holds now repeats the line.
      const container = renderGrid([
        timed(17, '09:00', '12:00', 'Review'),
        timed(17, '09:30', '11:00', 'Interview'),
        timed(17, '09:50', '09:55', 'Standup'),
        timed(17, '09:55', '10:00', 'Check-in'),
        timed(17, '10:30', '11:00', 'Retro'),
        timed(18, '09:00', '12:00', 'Workshop'),
      ]);
      const today = container.querySelector('.grid-day-body.today')!;
      const plane = today.querySelector(':scope > .grid-day-plane')!;
      const linePct = /^([\d.]+)%$/.exec(
        today.querySelector<HTMLElement>('.grid-now-line')!.style.top,
      )?.[1];

      expect(linePct, 'no percentage top on the line').toBeDefined();
      expect(plane.classList.contains('grid-day-plane-now')).toBe(true);
      // The same number the line is placed by, so the copy cannot sit apart from the original.
      expect(property(plane, '--calendar-card-grid-now-y')).toBe(`${linePct}cqh`);

      const titleOf = (block: Element) => block.querySelector('.event-title')?.textContent?.trim();
      const blocks = [...plane.querySelectorAll(':scope > .grid-event')];
      expect(blocks.map(titleOf).sort()).toEqual([
        'Check-in',
        'Interview',
        'Retro',
        'Review',
        'Standup',
      ]);
      for (const block of blocks) {
        const underWay = ['Review', 'Interview'].includes(titleOf(block) ?? '');
        const top = /^([\d.]+)%$/.exec(property(block, '--calendar-card-grid-block-top'))?.[1];
        expect(top, 'no percentage top on the block').toBeDefined();
        expect(block.classList.contains('grid-event-now'), titleOf(block)).toBe(underWay);
        expect(property(block, '--calendar-card-grid-block-top-cqh'), titleOf(block)).toBe(
          underWay ? `${top}cqh` : '',
        );
      }

      // Another day carries neither: no line there, so nothing to repeat.
      const other = [...container.querySelectorAll('.grid-day-body:not(.today) .grid-day-plane')];
      expect(other.length).toBeGreaterThan(0);
      for (const otherPlane of other) {
        expect(otherPlane.classList.contains('grid-day-plane-now')).toBe(false);
        expect(property(otherPlane, '--calendar-card-grid-now-y')).toBe('');
        for (const block of otherPlane.querySelectorAll('.grid-event')) {
          expect(block.classList.contains('grid-event-now')).toBe(false);
          expect(property(block, '--calendar-card-grid-block-top-cqh')).toBe('');
        }
      }
    });

    it('never marks a +N strip: it has no fill, so the line beneath already shows through', () => {
      const container = renderGrid(
        [1, 2, 3, 4].map((n) => timed(17, '09:30', '11:00', `Call ${n}`)),
        buildConfig({
          view: 'grid',
          days_to_show: 3,
          time_grid: { overlap_layout: 'columns', max_simultaneous_events: 2 },
        }),
      );
      const strips = container.querySelectorAll('.grid-day-body.today .grid-event-overflow');

      expect(strips.length).toBeGreaterThan(0);
      for (const strip of strips) {
        expect(strip.classList.contains('grid-event-now')).toBe(false);
      }
      expect(container.querySelectorAll('.grid-day-body.today .grid-event-now').length).toBe(2);
    });

    it('repeats nothing when the line is switched off or the time is outside the band', () => {
      // Under way at 10:00 and reaching into the 14:00-18:00 band, so both cases draw a block
      // that a renderer ignoring the band could wrongly mark.
      const events = [timed(17, '09:00', '15:00', 'Review')];
      for (const time_grid of [
        { show_now_line: false },
        { start_time: '14:00', end_time: '18:00' },
      ]) {
        const container = renderGrid(
          events,
          buildConfig({ view: 'grid', days_to_show: 3, time_grid }),
        );

        expect(container.querySelectorAll('.grid-day-plane-now')).toHaveLength(0);
        expect(container.querySelectorAll('.grid-event-now')).toHaveLength(0);
        expect(container.querySelectorAll('.grid-day-body.today .grid-event').length).toBe(1);
        for (const block of container.querySelectorAll('.grid-event')) {
          expect(property(block, '--calendar-card-grid-block-top-cqh')).toBe('');
        }
      }
    });

    it('paints the copy in the color and thickness of the line, as the block background', () => {
      // A background, because that is what puts it over the block's fill and under
      // everything the block draws on top; and the same color and height as `.grid-now-line`.
      // The stylesheet states both twice, so this checks the two copies against each other.
      // Over a band of the card's own color a pixel wider each side, so the line stands off a
      // dark event's fill.
      const color = declared('.grid-now-line', 'background');
      const height = declared('.grid-now-line', 'height');
      const card = 'var(--calendar-card-background-color, var(--card-background-color))';

      expect(color).toBe('var(--calendar-card-grid-now-ink)');
      expect(height).toBe('2px');
      expect(declared(COPY, 'background-image').replace(/\s+/g, ' ')).toBe(
        `linear-gradient(${color}, ${color}), linear-gradient(${card}, ${card})`,
      );
      expect(declared(COPY, 'background-size').replace(/\s+/g, ' ')).toBe(
        `100% ${height}, 100% 4px`,
      );
      expect(declared(COPY, 'background-repeat')).toBe('no-repeat');
    });

    it('keeps the copy behind a feature check, so an engine without container units skips it', () => {
      // Without the guard such an engine drops only the position, and draws the copy at the
      // top of the block instead. The guard tests the very construct the position uses.
      expect(CSS).toContain(
        `@supports (background-position: 0 calc(1cqh - clamp(0px, 1cqh, 100cqh))) { ${COPY} {`,
      );
    });

    it('positions the copy by the very clamp that places the block', () => {
      // The copy has to land where the block's own top puts the block, or the line steps at
      // every block edge. So the block's top is restated in container units, and this
      // reconciles the two expressions term for term: a change to the block's placement that
      // is not carried over to the copy fails here.
      // Both layers are placed from one property, centered on the time as the line is.
      expect(declared(COPY, 'background-position').replace(/\s+/g, ' ')).toBe(
        '0 calc(var(--calendar-card-grid-now-in-block) - 1px), ' +
          '0 calc(var(--calendar-card-grid-now-in-block) - 2px)',
      );
      const position = declared(COPY, '--calendar-card-grid-now-in-block').replace(/\s+/g, ' ');
      const prefix = 'calc(var(--calendar-card-grid-now-y) - ';
      expect(position.startsWith(prefix), position).toBe(true);
      expect(position.endsWith(')')).toBe(true);
      const copied = position.slice(prefix.length, -1).trim();
      const blockTop = declared('.grid-event, .grid-event-backdrop', 'top');

      expect(blockTop).toContain('clamp(');
      expect(
        swap(
          swap(
            swap(
              copied,
              'var(--calendar-card-grid-block-top-cqh)',
              'var(--calendar-card-grid-block-top)',
            ),
            'min(var(--calendar-card-grid-block-floor), 100cqh)',
            'var(--calendar-card-grid-block-min-height)',
          ),
          '100cqh',
          '100%',
        ),
      ).toBe(blockTop);
      // ...and the substitution above is honest: the block's min-height is the same `min()`.
      expect(
        declared('.grid-event, .grid-event-backdrop', '--calendar-card-grid-block-min-height'),
      ).toBe('min(var(--calendar-card-grid-block-floor), 100%)');
    });
  });
});

/**
 * A timed block can be narrower than one word of its title, and `break-word` then broke
 * inside the word: "Sprin / t / plann". Each word is its own element now, so the title wraps
 * at spaces and the stylesheet cuts a word that is too wide with an ellipsis.
 */
describe('grid titles that wrap at spaces', () => {
  const titleOf = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('.grid-event .event-title')!;
  const wordsOf = (container: HTMLElement) =>
    [...titleOf(container).querySelectorAll('.title-word')].map((word) => word.textContent);

  it('draws each word of a timed title as its own element, and keeps the text', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Parent-teacher meeting')]);

    expect(wordsOf(container)).toEqual(['Parent-', 'teacher', 'meeting']);
    expect(titleOf(container).textContent?.trim()).toBe('Parent-teacher meeting');
  });

  it('keeps the words inside one inline wrapper, so the spaces between them render', () => {
    // `.event-title` is a -webkit-box, which Chrome lays out as the legacy flexbox when no
    // line clamp applies, and that drops whitespace between the box's own children. Words
    // placed directly inside it rendered run together ("Homeoffice") on every unlabeled
    // title; measured in Chromium, the gap was 0px without the wrapper and a space with it.
    const title = titleOf(renderGrid([timed(17, '09:00', '10:00', 'Home office')]));
    const wrappers = title.querySelectorAll(':scope > .title-words');

    expect(wrappers).toHaveLength(1);
    // The words are ordered by the line's direction unless something states their own, so
    // an English title on a right-to-left dashboard would read "office Home" without it.
    // The title states it, and the wrapper must not: `dir="auto"` skips a descendant with a
    // `dir` of its own, so with both set the title would find no letters and resolve to
    // left-to-right, cutting a Hebrew title at its beginning on every dashboard.
    expect(title.getAttribute('dir')).toBe('auto');
    expect(wrappers[0].hasAttribute('dir')).toBe(false);
    expect(title.querySelectorAll(':scope > .title-word')).toHaveLength(0);
    expect(wrappers[0].querySelectorAll(':scope > .title-word')).toHaveLength(2);
    expect(wrappers[0].textContent).toBe('Home office');
  });

  it("keeps a title on the dashboard's side while it carries its own direction", () => {
    // `dir="auto"` would align an uncut Hebrew title to the right of an English block. The
    // explicit side follows the dashboard instead; `match-parent` would say the same and
    // Chromium resolves it against the title's own direction, so it is not used.
    const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      expect(start, `no rule for ${selector}`).toBeGreaterThan(-1);
      return css.slice(start, css.indexOf('}', start));
    };

    expect(rule('.grid-event-disclosure .summary:dir(ltr) > .event-title')).toContain(
      'text-align: left',
    );
    expect(rule('.grid-event-disclosure .summary:dir(rtl) > .event-title')).toContain(
      'text-align: right',
    );
    expect(css).not.toContain('match-parent');
  });

  it('leaves a run in a script written without spaces to the browser', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', '会議 Quarterly review')]);

    expect(wordsOf(container)).toEqual(['Quarterly', 'review']);
    expect(titleOf(container).textContent?.trim()).toBe('会議 Quarterly review');
  });

  it('leaves a scrolling title as one line of text', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Sprint planning')],
      buildConfig({ view: 'grid', days_to_show: 3, scroll_long_titles: true }),
    );

    expect(wordsOf(container)).toEqual([]);
    expect(titleOf(container).querySelector('.event-title-scroll')?.textContent).toBe(
      'Sprint planning',
    );
  });

  it('touches neither the all-day banners nor column view', () => {
    const grid = renderGrid([allDay('2026-06-17', '2026-06-19', 'Grandparents visiting')]);
    expect(grid.querySelectorAll('.grid-banner .title-word')).toHaveLength(0);

    const column = renderColumn(
      [timed(17, '09:00', '10:00', 'Sprint planning')],
      buildConfig({ view: 'column', days_to_show: 3 }),
    );
    expect(column.querySelector('.event-title')?.textContent?.trim()).toBe('Sprint planning');
    expect(column.querySelectorAll('.title-word')).toHaveLength(0);
  });
});

describe('the axis', () => {
  it('uses the default time band as the control row for block-key probes', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3 }),
    );

    expect(geometry(container.querySelector('.grid-event')!).top).toBeCloseTo((120 / 900) * 100, 6);
  });

  it('reads the time band from the time_grid block', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { start_time: '09:00' } }),
    );

    expect(geometry(container.querySelector('.grid-event')!).top).toBeCloseTo(0, 6);
  });

  it('ignores the former grid block key', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        grid: { start_time: '09:00' },
      } as unknown as Partial<Types.Config>),
    );

    expect(geometry(container.querySelector('.grid-event')!).top).toBeCloseTo((120 / 900) * 100, 6);
  });

  it('labels each whole hour in the band, the closing one included', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '08:00', end_time: '11:00' },
      }),
    );

    const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
      axisText(element),
    );

    // 11:00 is labeled because it falls on the cadence, not because it is the end — the
    // end boundary is treated exactly as an interior one. `axisLabelMinutes` emits it, so
    // there is one label list rather than a label list with a special case appended to it.
    expect(labels).toEqual(['8', '9', '10', '11']);
  });

  it('leaves a band end that is off the cadence unlabeled', () => {
    // The maintainer's rule at the shipped hourly cadence: no labels beyond the full-hour
    // ones. A closing label at `10:30` names a time no other label names, half an hour
    // below the `10` that does. The half-hourly cadence is the case below, where every
    // label names a half hour and this one is no longer the odd one out.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '08:00', end_time: '10:30' },
      }),
    );

    const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
      axisText(element),
    );

    expect(labels).toEqual(['8', '9', '10']);
    expect(labels).not.toContain('10:30');
  });

  it('isolates each 12-hour axis label, and leaves a 24-hour one as it is', () => {
    // A 12-hour label alone in a right-to-left gutter read "AM 9": AM is its only strong
    // letter, so the digits took the line's direction and went to its far side. Isolated, the
    // label is one left-to-right unit, as "9" alone already is. The sizer reads the same
    // text, so the gutter is measured from what is drawn.
    for (const [use24h, expected] of [
      [false, ['\u20688\u00a0AM\u2069', '\u20689\u00a0AM\u2069']],
      [true, ['8', '9']],
    ] as const) {
      const container = renderGrid(
        [timed(17, '08:00', '08:30', 'Standup')],
        buildConfig({
          view: 'grid',
          days_to_show: 3,
          time_24h: use24h,
          time_grid: { start_time: '08:00', end_time: '09:00' },
        }),
      );
      const raw = (selector: string) =>
        Array.from(container.querySelectorAll(selector)).map((element) =>
          element.textContent?.trim(),
        );

      expect(raw('.grid-axis-label'), use24h ? '24-hour' : '12-hour').toEqual(expected);
      expect(raw('.grid-axis-sizer > span:not(.grid-now-pill-sample)')).toEqual(expected);
    }
  });

  it('reads a 24:00 band end as midnight rather than as hour 24', () => {
    // `24:00` is the one bound that is a minute count rather than a clock reading, and it
    // is reachable straight from the editor. It IS a whole hour, so it is labeled — and
    // unwrapped it labels `24` in 24-hour mode and — worse, because it looks like a real
    // time — `12 PM` in 12-hour mode, since 24 is not less than 12 and 24 % 12 is 0.
    for (const [use24h, expected] of [
      [true, '0'],
      [false, '12 AM'],
    ] as const) {
      const container = renderGrid(
        [timed(17, '23:00', '23:30', 'Late')],
        buildConfig({
          view: 'grid',
          days_to_show: 3,
          time_24h: use24h,
          time_grid: { start_time: '22:00', end_time: '24:00' },
        }),
      );

      const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
        axisText(element),
      );

      expect(labels.slice(-1)[0]).toBe(expected);
    }
  });

  it('sits the closing label above its rule, mirroring the first label below its own', () => {
    // Both treatments come out of one clamp in the stylesheet rather than out of two
    // declarations, so the symmetry cannot drift: the first label resolves the lower bound
    // and lands flush at the top, entirely below its rule; the closing label at 100%
    // resolves the upper bound and lands flush at the bottom, entirely above the rule that
    // closes the body. What this pins is the input that makes that happen — a closing
    // label written at anything under 100% would sit inside the body instead.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '08:00', end_time: '11:00' },
      }),
    );
    const labels = Array.from(container.querySelectorAll<HTMLElement>('.grid-axis-label'));

    expect(labels[0].style.getPropertyValue('--calendar-card-grid-axis-label-top')).toBe('0%');
    expect(labels.slice(-1)[0]?.style.getPropertyValue('--calendar-card-grid-axis-label-top')).toBe(
      '100%',
    );
  });

  it('sizes the axis gutter from every label it draws', () => {
    // The gutter is `max-content` by default, so its width comes from the hidden sizer. A
    // label left out of it would be clipped by the axis's own `overflow: hidden` rather
    // than widening the track it sits in — and the widest label is not always the first.
    // Reconciled against the labels actually drawn rather than against a literal list, so
    // the two cannot drift apart the next time the label rule changes.
    const container = renderGrid(
      [timed(17, '23:00', '23:30', 'Late')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: false,
        time_grid: { start_time: '22:00', end_time: '24:00' },
      }),
    );

    const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
      axisText(element),
    );

    expect(labels, 'no labels rendered').toEqual(['10 PM', '11 PM', '12 AM']);
    expect(
      Array.from(
        requireElement<HTMLElement>(container, '.grid-axis-sizer').querySelectorAll(
          ':scope > span:not(.grid-now-pill-sample)',
        ),
      ).map((span) => axisText(span)),
    ).toEqual(labels);
  });

  it('closes the body with a rule at the band end, spanning the day tracks only', () => {
    // The hour gradient paints each rule downward from its boundary, so the one at 100%
    // falls outside the box and the body trailed off into the card's padding — worst under
    // a block carrying the clipped-end marking, which said "this continues past the
    // window" with nothing to continue past.
    //
    // Reconciled against `renderRules` rather than asserted against a literal, because
    // "matching the hour rules" is the claim: both must span from track 2, and the closing
    // rule must sit at the END of the body row so it grows up into the last pixel of the
    // body rather than down into the padding.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { start_time: '08:00' } }),
    );
    const end = requireElement<HTMLElement>(container, '.grid-boundary-body-end');
    const hourly = requireElement<HTMLElement>(container, '.grid-rules');
    const days = container.querySelectorAll('.grid-day-body').length;

    expect(days, 'no day columns rendered').toBeGreaterThan(0);
    expect(hourly.style.gridColumn).toBe(`2 / span ${days}`);
    expect(end.style.gridColumn).toBe('2 / -1');
    expect(end.style.gridRow).toBe('4');
    expect(end.style.alignSelf).toBe('end');

    // Same ink as the rules it closes, read from the same resolved value rather than from
    // a second option — a closing rule in a different gray is worse than none.
    expect(end.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe(
      requireElement<HTMLElement>(container, '.grid-container').style.getPropertyValue(
        '--calendar-card-grid-rule-color',
      ),
    );
  });

  it('draws the closing rule only where the ruling cadence would have drawn one', () => {
    // The maintainer's three cases. The closing element is the gradients' missing last
    // rule — a gradient paints downward from each boundary and the one at 100% falls
    // outside the box — so it exists exactly where an interior boundary at the same time
    // would have been ruled, and nowhere else. Drawn unconditionally, `21:30` on hourly
    // rules got a line at a time the cadence never rules.
    const cases = [
      { end_time: '21:00', slot_minutes: 60, ruled: true },
      { end_time: '21:30', slot_minutes: 60, ruled: false },
      { end_time: '21:30', slot_minutes: 30, ruled: true },
      { end_time: '24:00', slot_minutes: 60, ruled: true },
    ] as const;

    for (const { end_time, slot_minutes, ruled } of cases) {
      const container = renderGrid(
        [timed(17, '09:00', '10:00', 'Standup')],
        buildConfig({
          view: 'grid',
          days_to_show: 3,
          time_grid: { start_time: '07:00', end_time, slot_minutes },
        }),
      );

      // The ruled backdrop is always there; only the closing rule is conditional. Reading
      // both is what keeps a render that produced no grid at all from passing as "no
      // closing rule".
      expect(
        container.querySelectorAll('.grid-rules'),
        `${end_time} at ${slot_minutes}min rendered no ruling`,
      ).toHaveLength(1);
      expect(
        container.querySelectorAll('.grid-boundary-body-end'),
        `${end_time} at ${slot_minutes}min: closing rule`,
      ).toHaveLength(ruled ? 1 : 0);
    }
  });

  it('labels the closing boundary only where it is a whole hour', () => {
    // The other half of the same rule, and the half that differs from it: `21:30` at
    // 30-minute slots IS ruled and is still not labeled, because there are no labels
    // beyond the full-hour ones. Both are asserted from one render so the pair cannot be
    // read as agreeing when it does not.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '07:00', end_time: '21:30', slot_minutes: 30 },
      }),
    );
    const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
      axisText(element),
    );

    expect(container.querySelectorAll('.grid-boundary-body-end')).toHaveLength(1);
    expect(labels.slice(-1)[0]).toBe('21');
    expect(labels).toHaveLength(15);
  });

  it('positions labels by the same percentages as the events', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: { start_time: '08:00', end_time: '12:00' },
      }),
    );

    const nineOClock = Array.from(container.querySelectorAll<HTMLElement>('.grid-axis-label')).find(
      (element) => axisText(element) === '9',
    );
    const block = container.querySelector<HTMLElement>('.grid-event')!;

    // A label laid out by one rule and a block by another is exactly how an axis ends up
    // measuring nothing.
    expect(
      Number.parseFloat(nineOClock!.style.getPropertyValue('--calendar-card-grid-axis-label-top')),
    ).toBeCloseTo(geometry(block).top, 6);
  });

  it('rules once an hour by default, so every rule on the card carries a label', () => {
    const hourly = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3 }),
    );
    const rules = hourly.querySelector<HTMLElement>('.grid-container')!;
    const slotPct = rules.style.getPropertyValue('--calendar-card-grid-slot-pct');
    const hourPct = rules.style.getPropertyValue('--calendar-card-grid-hour-pct');

    // Two gradients are always painted. At the default they coincide exactly, which is
    // what "one rule per hour" means in the rendered output — the slot gradient adds no
    // rule of its own between two hours.
    expect(slotPct).toBe(hourPct);
    expect(rules.style.getPropertyValue('--calendar-card-grid-slot-offset')).toBe(
      rules.style.getPropertyValue('--calendar-card-grid-hour-offset'),
    );

    // The arm that must differ, so the equality above is a property of the default and
    // not of the arithmetic: half-hourly rules put a second rule between every pair.
    const halfHourly = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { slot_minutes: 30 } }),
    );
    const denser = halfHourly.querySelector<HTMLElement>('.grid-container')!;

    expect(denser.style.getPropertyValue('--calendar-card-grid-slot-pct')).not.toBe(
      denser.style.getPropertyValue('--calendar-card-grid-hour-pct'),
    );
    expect(Number.parseFloat(denser.style.getPropertyValue('--calendar-card-grid-slot-pct'))).toBe(
      Number.parseFloat(slotPct) / 2,
    );
  });

  it('aligns slot and hour rules to clock boundaries in a half-past band', () => {
    const container = renderGrid(
      [timed(17, '07:00', '08:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { start_time: '06:30', end_time: '09:00', slot_minutes: 20 },
      }),
    );
    const rules = container.querySelector<HTMLElement>('.grid-container')!;

    // 06:40 is 10 minutes into the 150-minute band; 07:00 is 30 minutes in.
    expect(
      Number.parseFloat(rules.style.getPropertyValue('--calendar-card-grid-slot-offset')),
    ).toBeCloseTo((10 / 150) * 100, 6);
    expect(
      Number.parseFloat(rules.style.getPropertyValue('--calendar-card-grid-hour-offset')),
    ).toBeCloseTo((30 / 150) * 100, 6);
  });

  it('drops the labels when they are switched off but keeps the scale', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { show_axis_labels: false } }),
    );

    expect(container.querySelectorAll('.grid-axis-label')).toHaveLength(0);
    expect(container.querySelector('.grid-rules')).not.toBeNull();
  });

  it('draws nothing at all when the labels are off, whatever the cadence asks for', () => {
    // The cadence is moot without the labels, and must not cost anything: no sizer, no
    // spans, no phantom width for a `max-content` gutter to size itself from. The
    // half-hourly cadence is the one that would show it, because it is the one whose
    // sizer is wider than the hourly one.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_grid: { show_axis_labels: false, axis_label_minutes: 30 },
      }),
    );

    expect(container.querySelectorAll('.grid-axis-label')).toHaveLength(0);
    expect(container.querySelector('.grid-axis-sizer')).toBeNull();
    expect(container.querySelectorAll('.grid-axis')).toHaveLength(0);
  });

  it('keeps the labels off when an all-day event is also on screen', () => {
    // The fixture above has no all-day event, and for one build that was the difference
    // between a passing test and a true one. The axis was rendered whenever a band
    // existed, so that it could hold an `all day` caption in the gutter; the caption was
    // later removed and the widened condition stayed. Hour labels then vanished on a day
    // with nothing all-day and came back the moment one appeared.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup'), allDay('2026-06-17', '2026-06-18', 'Holiday')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { show_axis_labels: false } }),
    );

    expect(container.querySelectorAll('.grid-banner')).toHaveLength(1);
    expect(container.querySelectorAll('.grid-axis-label')).toHaveLength(0);
  });

  it('sizes the gutter from the hour labels alone, band or no band', () => {
    // The hidden sizer is the only thing contributing width to a `max-content` gutter, and
    // it used to carry the translated all-day caption too. So the column that numbers the
    // hours was as wide as `ganztagig` whenever any all-day event existed -- in German,
    // measurably wider than in English on identical hours.
    const sizerText = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('.grid-axis-sizer span')).map((span) => axisText(span));

    const withBand = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup'), allDay('2026-06-17', '2026-06-18', 'Feiertag')],
      buildConfig({ view: 'grid', days_to_show: 3, language: 'de' }),
    );
    const withoutBand = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, language: 'de' }),
    );

    expect(withBand.querySelectorAll('.grid-banner')).toHaveLength(1);
    expect(sizerText(withBand)).not.toContain('ganztägig');
    expect(sizerText(withBand)).toEqual(sizerText(withoutBand));
  });

  it('falls back to the default band when a bound is unparseable', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({ view: 'grid', days_to_show: 3, time_grid: { start_time: 'nonsense' } }),
    );

    // 07:00-22:00, so 09:00 is 120 minutes into a 900-minute band. A half-honored band
    // would put it somewhere else entirely.
    expect(geometry(container.querySelector('.grid-event')!).top).toBeCloseTo((120 / 900) * 100, 6);
  });
});

describe('how often the axis is labeled', () => {
  function labelsAt(
    cadence: Types.TimeGridAxisLabelMinutes | undefined,
    use24h: boolean,
    startTime: string,
    endTime: string,
  ): string[] {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: use24h,
        time_grid: {
          start_time: startTime,
          end_time: endTime,
          ...(cadence === undefined ? {} : { axis_label_minutes: cadence }),
        },
      }),
    );

    return Array.from(container.querySelectorAll('.grid-axis-label')).map(
      (element) => axisText(element) ?? '',
    );
  }

  // 🚨 The default has to be pinned against a cadence that is NOT the default, or this
  // whole family is invisible to a suite built from default config — the option would
  // render today's gutter whatever it was set to and every assertion below would still
  // pass. Both halves are asserted here: leaving the key out is the same as writing 60,
  // and writing 30 is demonstrably not.
  it('labels every hour when nothing asks otherwise, and only then', () => {
    const shipped = labelsAt(undefined, true, '07:00', '11:00');

    expect(shipped).toEqual(['7', '8', '9', '10', '11']);
    expect(labelsAt(60, true, '07:00', '11:00')).toEqual(shipped);
    expect(labelsAt(30, true, '07:00', '11:00')).not.toEqual(shipped);
  });

  // The four cadences on a band that opens on an even hour, so the phase question does
  // not confound the format question.
  it.each([
    [30, ['8:00', '8:30', '9:00', '9:30', '10:00', '10:30', '11:00', '11:30', '12:00']],
    [60, ['8', '9', '10', '11', '12']],
    [120, ['8', '10', '12']],
    [180, ['9', '12']],
  ] as const)('draws a %i-minute cadence in 24-hour format as %j', (cadence, expected) => {
    expect(labelsAt(cadence, true, '08:00', '12:00')).toEqual(expected);
  });

  // Same band in 12-hour format. `12:30 PM` is the widest label the card can draw, which
  // is what `GRID_MAX_CONTENT_AXIS_MINUTES_PX` in `view.ts` reserves for.
  it.each([
    [
      30,
      [
        '8:00 AM',
        '8:30 AM',
        '9:00 AM',
        '9:30 AM',
        '10:00 AM',
        '10:30 AM',
        '11:00 AM',
        '11:30 AM',
        '12:00 PM',
      ],
    ],
    [60, ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM']],
    [120, ['8 AM', '10 AM', '12 PM']],
    [180, ['9 AM', '12 PM']],
  ] as const)('draws a %i-minute cadence in 12-hour format as %j', (cadence, expected) => {
    expect(labelsAt(cadence, false, '08:00', '12:00')).toEqual(expected);
  });

  // 🚨 The phase, on a band that does NOT open on an even hour. Labels are phased from
  // midnight, so the set is the one a clock would name whatever the band opens on. Phasing
  // on the band's own start would read `6:30, 7:30, 8:30` at the shipped hourly cadence —
  // half-hour labels in a gutter that reads `7, 8, 9` today, on the cadence every existing
  // card is on. That is the case that decided it.
  it.each([
    [30, ['6:30', '7:00', '7:30', '8:00', '8:30', '9:00']],
    [60, ['7', '8', '9']],
    [120, ['8']],
    [180, ['9']],
  ] as const)(
    'phases a %i-minute cadence on midnight, not on a 06:30 band start',
    (cadence, expected) => {
      expect(labelsAt(cadence, true, '06:30', '09:00')).toEqual(expected);
    },
  );

  // The maintainer's own case, both ways round: at the half-hourly cadence the closing
  // `21:30` earns a label on exactly the terms an interior `21:30` would, and at the
  // hourly one it earns none on exactly those same terms.
  it('labels a 21:30 band end at the half-hourly cadence and not at the hourly one', () => {
    const half = labelsAt(30, true, '20:00', '21:30');
    const hourly = labelsAt(60, true, '20:00', '21:30');

    expect(half).toEqual(['20:00', '20:30', '21:00', '21:30']);
    expect(half.slice(-1)[0]).toBe('21:30');
    expect(hourly).toEqual(['20', '21']);
    expect(hourly).not.toContain('21:30');
  });

  // A label the ruling does not draw is expected rather than a fault: labels live in the
  // gutter and the rules live under the events, so the two are independent by design.
  it('draws a half-hour label against hourly ruling without adding a rule for it', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: {
          start_time: '08:00',
          end_time: '10:00',
          axis_label_minutes: 30,
          slot_minutes: 60,
        },
      }),
    );
    const rules = requireElement<HTMLElement>(container, '.grid-container');

    expect(
      Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
        axisText(element),
      ),
    ).toEqual(['8:00', '8:30', '9:00', '9:30', '10:00']);
    // The slot gradient is `transparent` at `slot_minutes: 60`, so the body draws one
    // rule an hour and the 8:30 label stands alone in the gutter.
    expect(rules.style.getPropertyValue('--calendar-card-grid-slot-color')).toBe('transparent');
    expect(
      Number.parseFloat(rules.style.getPropertyValue('--calendar-card-grid-hour-pct')),
    ).toBeCloseTo((60 / 120) * 100, 6);
  });

  it('sizes the gutter from the minute labels it actually draws', () => {
    // `max-content` reads the hidden sizer, so a wider label family has to reach it or the
    // axis clips its own labels under `overflow: hidden`. Reconciled against the drawn
    // labels rather than a literal, so the two cannot drift.
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: false,
        time_grid: { start_time: '10:00', end_time: '11:00', axis_label_minutes: 30 },
      }),
    );
    const labels = Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
      axisText(element),
    );

    expect(labels, 'no labels rendered').toEqual(['10:00 AM', '10:30 AM', '11:00 AM']);
    expect(
      Array.from(
        requireElement<HTMLElement>(container, '.grid-axis-sizer').querySelectorAll(
          ':scope > span:not(.grid-now-pill-sample)',
        ),
      ).map((span) => axisText(span)),
    ).toEqual(labels);
  });

  it('still spells a 24:00 band end as midnight at every cadence', () => {
    for (const [cadence, expected] of [
      [30, '0:00'],
      [60, '0'],
      [120, '0'],
      [180, '0'],
    ] as const) {
      expect(labelsAt(cadence, true, '21:00', '24:00').slice(-1)[0], `cadence ${cadence}`).toBe(
        expected,
      );
    }
  });

  it('falls back to the hourly cadence on a value outside the offered set', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: {
          start_time: '08:00',
          end_time: '10:00',
          axis_label_minutes: 45 as Types.TimeGridAxisLabelMinutes,
        },
      }),
    );

    expect(
      Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
        axisText(element),
      ),
    ).toEqual(['8', '9', '10']);
  });

  it('reads a legacy string cadence as the numeric type the card declares', () => {
    const container = renderGrid(
      [timed(17, '09:00', '10:00', 'Standup')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        time_24h: true,
        time_grid: {
          start_time: '08:00',
          end_time: '09:00',
          axis_label_minutes: '30' as unknown as Types.TimeGridAxisLabelMinutes,
        },
      }),
    );

    expect(
      Array.from(container.querySelectorAll('.grid-axis-label')).map((element) =>
        axisText(element),
      ),
    ).toEqual(['8:00', '8:30', '9:00']);
  });
});

describe('the grid reuses the shared leaves', () => {
  /** A `hass` whose formatter localizes conditions the way Home Assistant's does. */
  function weatherHass(): Types.Hass {
    return {
      states: {
        'weather.home': { entity_id: 'weather.home', state: 'sunny', attributes: {} },
      },
      callApi: async () => undefined,
      callService: vi.fn(),
      formatEntityState: (_stateObj: Types.HassEntity, state?: string) =>
        state === 'sunny' ? 'Sunny' : (state ?? ''),
    } as unknown as Types.Hass;
  }

  // The architectural claim the whole view split exists to support. Without this the
  // grid could quietly grow its own copy of the title/time/location markup, and the only
  // symptom would be the views drifting apart one option at a time.
  it('renders event bodies through the shared content leaf', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);

    expect(
      container.querySelector('.grid-event .grid-event-disclosure .event-content'),
    ).not.toBeNull();
  });

  it('threads event weather forecasts into timed grid detail rows', () => {
    const container = renderGrid(
      [timed(17, '14:00', '15:00', 'Forecasted review')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        weather: {
          entity: 'weather.home',
          position: 'event',
          event: { show_conditions: true, show_temp: true, max_lines: 2 },
        },
      }),
      weatherHass(),
      WEATHER,
    );
    const weather = requireElement(container, '.grid-event .time-location > .event-weather');
    const icon = requireElement<HTMLElement>(weather, 'ha-icon') as HTMLElement & { icon?: string };

    expect(icon.icon).toBe('mdi:weather-sunny');
    expect(weather.textContent).toContain('24°');
    expect(weather.querySelector('.weather-condition')?.textContent?.trim()).toBe('Sunny');
    expect(container.querySelector('.grid-event .summary-row .event-weather')).toBeNull();
  });

  it('gives progress its own row in the timed grid block, as column view does', () => {
    // The last of the three leaf placements to be harmonized with column view, and the one
    // that survived longest because nothing rendered it: an inline bar is a 60px chip
    // right-aligned on the time row, which in a narrow grid column reads as a stray artifact
    // rather than as progress. Column has always placed it on its own row under the title,
    // where it is as wide as the block, and grid now matches.
    const container = renderGrid(
      [timed(17, '09:30', '11:00', 'Running review')],
      buildConfig({ view: 'grid', days_to_show: 3, show_progress_bar: true }),
    );

    expect(container.querySelector('.grid-event .progress-bar-row')).not.toBeNull();
    expect(container.querySelector('.grid-event .time > .progress-bar')).toBeNull();
  });

  it('folds countdowns into the timed grid time text', () => {
    const container = renderGrid(
      [timed(17, '14:00', '15:00', 'Upcoming review')],
      buildConfig({ view: 'grid', days_to_show: 3, show_countdown: true }),
    );

    expect(container.querySelector('.grid-event .time > .time-countdown')).toBeNull();
    expect(container.querySelector('.grid-event .time-text > .time-countdown')).not.toBeNull();
  });

  it('sizes lanes from what the band shows, not from the whole day', () => {
    // Lanes are shared among overlapping events and decide each block's width, so the set
    // they are computed over is a layout decision. Computing it over the whole day let an
    // event nowhere on screen take a lane it would never draw into: a card showing only
    // the evening gave its one visible event half a column, with the other half empty,
    // because a lunchtime meeting outside the band still counted as overlapping it.
    //
    // The out-of-band event has to genuinely overlap the visible one for this to bite,
    // which is why the workshop starts before the band and the lunch sits inside it.
    const config = buildConfig({ view: 'grid', days_to_show: 1 });
    config.time_grid = { start_time: '18:00', end_time: '24:00' };

    const container = renderGrid(
      [timed(17, '08:00', '23:00', 'Long workshop'), timed(17, '12:00', '13:00', 'Lunch')],
      config,
    );
    const blocks = Array.from(container.querySelectorAll<HTMLElement>('.grid-event'));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].textContent).toContain('Long workshop');
    expect(
      blocks[0].getAttribute('style'),
      'the only visible event should own its column',
    ).toContain('calc(100%');
  });

  it('still lanes two events that both reach into the band', () => {
    // The control for the test above: the filter must narrow to the band, not to one event.
    // Lanes are what `overlap_layout: columns` draws; the cascade would nest the talk.
    const config = buildConfig({ view: 'grid', days_to_show: 1 });
    config.time_grid = { start_time: '18:00', end_time: '24:00', overlap_layout: 'columns' };

    const container = renderGrid(
      [timed(17, '08:00', '23:00', 'Long workshop'), timed(17, '19:00', '20:00', 'Evening talk')],
      config,
    );
    const blocks = Array.from(container.querySelectorAll<HTMLElement>('.grid-event'));

    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.getAttribute('style')).toContain('calc(50%');
    }
  });

  it('marks timed blocks as height-query containers for progressive disclosure', () => {
    const container = renderGrid([
      timed(18, '09:00', '09:30', 'Short sync'),
      timed(18, '10:00', '11:00', 'Long review'),
    ]);
    const blocks = container.querySelectorAll('.grid-event');

    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.querySelector('.event-title')).not.toBeNull();
      expect(block.querySelector('.grid-event-disclosure .time')).not.toBeNull();
      // happy-dom does not evaluate container queries, so this proves the renderer emits
      // short and tall blocks into the CSS mechanism. `stylesheet.test.ts` pins the
      // disclosure thresholds that a real browser applies inside the shadow root.
      expect(block.querySelector('.grid-event-disclosure')).not.toBeNull();
    }

    expect(geometry(blocks[0]).height).toBeLessThan(geometry(blocks[1]).height);
  });

  it('emits the title above every detail row it discloses', () => {
    // The wrapped time rung's height negotiation depends on this. It pays for a second line
    // before the withdrawal loop runs, and the title-fit pass runs after it -- which is only
    // safe if a taller time row cannot reflow the title. In a flex-start column of
    // `flex: 0 0 auto` items (pinned in `stylesheet.test.ts` and `grid-disclosure.test.ts`),
    // growing a later sibling cannot move an earlier one, so the argument reduces to source
    // order. Reconciled against `GRID_DETAIL_ROWS`, which is the withdrawal loop's own list,
    // and matched the way that loop matches -- by descendant search, since a detail row need
    // not be a direct child of the content box.
    const container = renderGrid(
      [{ ...timed(18, '09:00', '12:00', 'Long review'), location: 'Room 2' }],
      buildConfig({
        view: 'grid',
        show_progress_bar: true,
        time_grid: { show_location: true },
      }),
    );
    const content = requireElement(container, '.grid-event-disclosure .event-content');
    const summary = requireElement(content, '.summary-row');

    let found = 0;
    for (const row of GRID_DETAIL_ROWS) {
      const element = content.querySelector(row.selector);
      if (!element) continue;
      found += 1;
      expect(
        summary.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
        `${row.selector} must be emitted after the title`,
      ).toBeTruthy();
    }
    // A denominator, so an empty loop cannot pass as agreement. This caught exactly that:
    // the first version of this test matched direct children only, drew nothing, and passed.
    expect(found, 'no detail row was drawn, so nothing above was tested').toBeGreaterThan(1);
  });

  it('renders day headers through the shared column-style header leaf', () => {
    const container = renderGrid(
      // An all-day event as well as a timed one, so there is a band for the spanning rule
      // to close. Without one row 3 collapses and only the heavier lower rule is drawn.
      [timed(17, '09:00', '10:00', 'Standup'), allDay('2026-06-17', '2026-06-18', 'Holiday')],
      buildConfig({
        view: 'grid',
        days_to_show: 3,
        today_indicator: true,
        weather: { entity: 'weather.home', position: 'date' },
        time_grid: {
          day_header_separator_width: '2px',
          day_header_separator_color: 'rgb(1, 2, 3)',
        },
      }),
      null,
      WEATHER,
    );
    const header = requireElement(container, '.grid-day-header');
    const content = requireElement(header, '.column-date-content');

    expect(requireElement(content, '.weekday')).not.toBeNull();
    expect(requireElement(content, '.day')).not.toBeNull();
    expect(requireElement(content, '.weather').parentElement).toBe(content);
    expect(requireElement(content, '.today-indicator-container.inline')).not.toBeNull();

    // 🚨 The leaf's own separator is the one thing grid does NOT take from it, and this
    // config is exactly the case that used to produce two rules at one boundary. Column
    // draws `day_header_separator_*` inside each day's header, which `day_spacing` cuts
    // into one dash per column; grid spends the same option on the unbroken rule between
    // the date row and the all-day band. So the per-day rule must be absent here and the
    // spanning rule must carry what was configured — asserted together, because either
    // alone would pass while the option drew nothing at all.
    expect(header.querySelectorAll('.column-header-separator')).toHaveLength(0);

    const spanning = requireElement<HTMLElement>(container, '.grid-boundary-band-top');

    expect(spanning.style.height).toBe('2px');
    expect(spanning.style.getPropertyValue('--calendar-card-grid-rule-paint')).toBe('rgb(1, 2, 3)');

    // ...and column view still draws it inside its header, so this is grid diverging
    // rather than the leaf losing the feature.
    const columnHeader = requireElement<HTMLElement>(
      renderColumn(
        [timed(17, '09:00', '10:00', 'Standup')],
        buildConfig({
          view: 'column',
          days_to_show: 3,
          column: {
            day_header_separator_width: '2px',
            day_header_separator_color: 'rgb(1, 2, 3)',
          },
        }),
      ),
      '.column-header-separator',
    );

    expect(columnHeader.style.borderTopWidth).toBe('2px');
  });

  it('gives a block an accent bar and a banner none', () => {
    // One test, both arms, because either alone is satisfiable by an accident: a banner
    // assertion on its own would pass if the accent stopped reaching the grid at all, and
    // a block assertion on its own says nothing about the banner. A banner is already
    // filled with its calendar's color, so a bar on top of it named nothing — and as a
    // border against the rounded cap it curved into a crescent that read as a separate shape.
    const container = renderGrid([
      timed(17, '09:00', '10:00', 'Standup'),
      allDay('2026-06-17', '2026-06-18', 'Holiday'),
    ]);
    const block = requireElement(container, '.grid-event').getAttribute('style') ?? '';
    const banner = requireElement(container, '.grid-banner').getAttribute('style') ?? '';

    expect(block).toContain('--calendar-card-event-accent-bar-color');
    expect(banner).not.toContain('--calendar-card-event-accent-bar-color');
    expect(requireElement(container, '.grid-event').firstElementChild?.className).toBe(
      'event-accent-bar',
    );
    expect(requireElement(container, '.grid-banner').querySelector('.event-accent-bar')).toBeNull();
    // ...and the fill is still there, so "no bar" is not "no accent".
    expect(banner).toMatch(/background-color:\s*\S/);
  });

  it('carries the entity accent onto a block, as the other views do', () => {
    const container = renderGrid([timed(17, '09:00', '10:00', 'Standup')]);
    const style = container.querySelector('.grid-event')!.getAttribute('style') ?? '';

    expect(style).toContain('--calendar-card-event-accent-bar-color');

    // Grid ships a tinted background by default where the list ships none, so the mere
    // presence of a non-empty `background-color` is the assertion: it can only be there
    // if `event_background_opacity: 20` reached the renderer through the view's
    // divergent defaults.
    //
    // 🚨 Do not tighten this to expect `rgba(`. `convertToRGBA` resolves a hex by reading
    // `getComputedStyle().color` off a temporary element, which happy-dom does not
    // implement — so under test the hex comes back unchanged, while a browser returns
    // `rgba(3, 169, 244, 0.2)`. Asserting the alpha form here fails for a reason that has
    // nothing to do with this view.
    expect(style).toMatch(/background-color:\s*\S/);
  });
});

describe('malformed events do not crash grid rendering', () => {
  it('safely handles events with missing, inverted, or unparseable timestamps and summaries', () => {
    const malformedEvents: Types.CalendarEventData[] = [
      {
        start: {},
        end: {},
        summary: 'Missing dates',
        _entityId: 'calendar.personal',
      } as unknown as Types.CalendarEventData,
      {
        start: { dateTime: 'invalid-date' },
        end: { dateTime: 'invalid-date' },
        summary: 'Invalid dateTime',
        _entityId: 'calendar.personal',
      },
      {
        start: { date: 'not-a-date' },
        end: { date: 'not-a-date' },
        summary: 'Invalid all-day date',
        _entityId: 'calendar.personal',
      },
      {
        start: { dateTime: new Date(2026, 5, 17, 12, 0).toISOString() },
        end: { dateTime: new Date(2026, 5, 17, 10, 0).toISOString() },
        summary: 'Inverted times',
        _entityId: 'calendar.personal',
      },
      {
        start: { dateTime: new Date(2026, 5, 17, 10, 0).toISOString() },
        end: { dateTime: new Date(2026, 5, 17, 11, 0).toISOString() },
        summary: undefined as unknown as string,
        _entityId: 'calendar.personal',
      },
      {
        start: { date: '2026-06-17' },
        end: { date: '2026-06-16' },
        summary: 'Inverted all-day dates',
        _entityId: 'calendar.personal',
      },
    ];

    let container: HTMLElement | undefined;
    expect(() => {
      container = renderGrid(malformedEvents);
    }).not.toThrow();

    // Two of the six fixtures reach the grid, and exactly those two: the 10:00-11:00 event
    // whose only problem is a missing summary, and the inverted timed event, which becomes an
    // instant at its 12:00 start — the reminder marker List also shows it as. The inverted
    // all-day dates have no instant to fall back on and stay out. An earlier version asserted
    // `toBeGreaterThanOrEqual(0)`, which a length satisfies by definition: it reads as
    // coverage, cannot fail, and would have stayed green if the malformed entries had been
    // rendered as blocks or if the valid one had been discarded with them.
    const events = [...container!.querySelectorAll('.grid-event')];
    expect(events.length, 'only the usable events may reach the grid').toBe(2);
    expect(events.map((event) => event.textContent).join(' ')).toContain('Inverted times');
    expect(container!.textContent).not.toContain('Inverted all-day dates');
  });
});

/**
 * The split end time is emitted by one caller and styled by a rule that is deliberately not
 * scoped to that caller. This reconciles the two.
 *
 * `.time span` sets `display: inline-block` and `vertical-align: middle` on every span in a
 * time row. Both are wrong for `.time-end`: as a block container it swallows the leading
 * space of its own separator and renders `10:0012:00`, and as a middle-aligned box it sits
 * off the baseline its start time is on -- measured at 0.625px on 74 of 74 live rows before
 * the reset was added. The rule that resets both therefore has to reach `.time-end`
 * wherever it is drawn, not wherever it happens to be drawn today.
 *
 * Scoping it to `.grid-event-disclosure` would be correct right now and would arm both
 * traps for the next view that sets `splitTimeEnd: true` -- the `normalizeEntities` /
 * `serializeEntities` shape, where a note describes a hazard completely and correctly for
 * its neighbor and protects only itself. So the rule is unscoped, which is inert for every
 * view that does not emit the element, and this pins that it stays that way.
 *
 * Reconciled rather than listed: the callers are enumerated from source, so a second one
 * fails here instead of relying on its author having read the comment. Both directions
 * fail -- an added caller and a removed one.
 */
describe('the split end time and the rule that aligns it', () => {
  it('resets the row-wide span styling wherever a view draws a split range', () => {
    const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

    // The reset must not name a view. Anchored on the rule's own opening brace so a
    // descendant selector ending in the same text cannot satisfy it.
    const reset = css.match(/(^|[},]\s*)([^{},]*\.time-end)\s*\{([^}]*display:\s*inline;[^}]*)\}/m);
    expect(reset, 'no base .time-end rule setting display: inline').not.toBeNull();

    const selector = reset![2].trim();
    expect(selector).toBe('.time .time-actual .time-end');
    expect(selector).not.toContain('grid-event-disclosure');
    expect(reset![3]).toContain('vertical-align: baseline;');

    // The source of what is being reset. If this stops saying `middle` the reset becomes a
    // no-op that still reads as load-bearing, which is the failure this pair exists to make
    // visible from either side.
    expect(css).toMatch(
      /\.time span,[^{]*\{[^}]*display:\s*inline-block;[^}]*vertical-align:\s*middle;/,
    );

    // The rungs stay grid-scoped on purpose: those are fit-ladder decisions and the ladder
    // runs only in grid. A denominator, so an empty match set cannot read as agreement.
    const scoped = [...css.matchAll(/\.grid-event-disclosure[^{]*\.time-end\s*\{/g)];
    expect(scoped.length, 'the grid-scoped .time-end rungs went missing').toBeGreaterThan(1);
  });

  it('is reconciled against every caller that asks for a split end time', () => {
    const dir = join(process.cwd(), 'src/rendering');
    const callers = readdirSync(dir)
      .filter((name) => name.endsWith('.ts'))
      .filter((name) => /splitTimeEnd:\s*true/.test(readFileSync(join(dir, name), 'utf-8')))
      .sort();

    // Pinned by value, so adding a view that draws a split range fails here and sends its
    // author to the comment above rather than letting the new view inherit `inline-block`
    // and `middle` unnoticed. The unscoped rule already covers such a view; this is what
    // makes that a checked fact rather than a hope.
    expect(callers).toEqual(['grid.ts']);

    // And the flag defaults off, which is why every other view is unaffected. Without this
    // the pin above passes just as happily if the default flipped to true.
    const leaves = readFileSync(join(process.cwd(), 'src/rendering/leaves.ts'), 'utf-8');
    expect(leaves).toMatch(/splitTimeEnd\s*=\s*false/);
  });
});
