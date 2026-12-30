import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { declarations } from './helpers/css-declarations';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const subgrid = vi.hoisted(() => ({ supported: true }));
vi.mock('../src/utils/lanes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/lanes')>()),
  supportsSubgrid: () => subgrid.supported,
}));

/**
 * Grid where the browser has no subgrids: Safari before 16, as on iPadOS 15 (#1826), and Chrome
 * before 117. There the head and the all-day band's box hand their children back to the grid, and
 * the band, a grid of its own, lays its days out with the grid's gutter, which the card measures
 * in pixels for it.
 *
 * Nothing here lays anything out: happy-dom computes no layout and runs no `@supports`. How it
 * draws was measured in WebKit with subgrid made unknown to it, and is recorded in the change that
 * added it. What this file holds is that the fallback is in the card's stylesheet as written, and
 * that the card writes the gutter there and nowhere else.
 */

const FALLBACK = '@supports not (grid-template-columns: subgrid)';

describe('the stylesheet without subgrids (#1826)', () => {
  it('hands the head and the band back to the grid, under the feature the boxes need', () => {
    const all = declarations(cardStyles.cssText);
    const fallback = all
      .filter((d) => d.at.includes(FALLBACK))
      .map(({ at, selectors, property, value }) => ({ at, selectors, property, value }));
    expect(fallback).toEqual([
      {
        at: [FALLBACK],
        selectors: ['.grid-head', '.grid-allday-row'],
        property: 'display',
        value: 'contents',
      },
      {
        at: [FALLBACK],
        selectors: ['.grid-allday-row > .grid-allday-band'],
        property: 'grid-column',
        value: '2 / -1 !important',
      },
      {
        at: [FALLBACK],
        selectors: ['.grid-allday-row > .grid-allday-band'],
        property: 'margin-inline-start',
        value: 'calc( -1 * var(--calendar-card-grid-gap-px, var(--calendar-card-grid-gap, 0px)) )',
      },
      {
        at: [FALLBACK],
        selectors: ['.grid-allday-row > .grid-allday-band'],
        property: 'column-gap',
        value: 'var(--calendar-card-grid-gap-px, var(--calendar-card-grid-gap, 0px))',
      },
      {
        at: [FALLBACK],
        selectors: ['ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before'],
        property: 'grid-row',
        value: '1 / span 2',
      },
    ]);

    // The query names the very declarations it stands in for, so a browser without them takes it.
    const boxes = all.filter(
      (d) =>
        d.at.length === 0 &&
        d.selectors.join() === '.grid-head,.grid-allday-row' &&
        d.property.startsWith('grid-template-'),
    );
    expect(boxes.map((d) => `${d.property}: ${d.value}`)).toEqual([
      'grid-template-columns: subgrid',
      'grid-template-rows: subgrid',
    ]);
  });
});

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  requestUpdate(): void;
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];

  readonly observed: Element[] = [];

  constructor(readonly callback: ResizeObserverCallback) {
    RecordingResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {}

  fire(): void {
    this.callback([], this as unknown as ResizeObserver);
  }
}

const ANNA = 'calendar.anna';
const EVENTS = [
  {
    summary: 'Bakery run',
    start: { dateTime: '2026-06-17T09:00:00Z' },
    end: { dateTime: '2026-06-17T10:00:00Z' },
  },
  { summary: 'Sports day', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } },
];
const GAP = '--calendar-card-grid-gap-px';
const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  subgrid.supported = true;
  globalThis.ResizeObserver = originalResizeObserver;
  RecordingResizeObserver.instances = [];
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function mount(
  days: number,
  timeGrid: Record<string, unknown> = { day_spacing: '5%' },
  events = EVENTS,
): Promise<{ card: Card; grid: HTMLElement }> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({ entities: [ANNA], days_to_show: days, view: 'grid', time_grid: timeGrid });
  card.hass = {
    states: {
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: {} },
    } as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async () => events),
    callService: vi.fn(),
    callWS: vi.fn(async () => undefined),
    localize: () => '',
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector('.grid-event')).not.toBeNull());
  await card.updateComplete;
  return { card, grid: card.shadowRoot!.querySelector<HTMLElement>('.grid-container')! };
}

/**
 * Lays the day headers out 288px wide with this gutter between them, as a browser would report
 * them, left to right or right to left. happy-dom computes no layout.
 */
const layout = { gap: 48, rtl: false, gridWidth: 1000 };
function layOut(): void {
  // Laid out 1,000px wide; drawn as wide unless a test scales it.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('grid-container') ? 1000 : 0;
  });
  const real = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains('grid-container')) {
      return { width: layout.gridWidth, height: 0 } as DOMRect;
    }
    if (!this.classList.contains('grid-day-header')) return real.call(this);
    if (!layout.gridWidth)
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
    const index = Array.from(this.parentElement!.children)
      .filter((child) => child.classList.contains('grid-day-header'))
      .indexOf(this);
    const step = 288 + layout.gap;
    const left = layout.rtl ? 2000 - 288 - index * step : 96 + index * step;
    return { left, right: left + 288, top: 0, bottom: 0, width: 288, height: 0 } as DOMRect;
  });
}

function fire(grid: HTMLElement): void {
  const observer = RecordingResizeObserver.instances.find((o) => o.observed.includes(grid));
  expect(observer, 'nothing observes the grid').toBeDefined();
  observer!.fire();
}

const gapOf = (grid: HTMLElement) => grid.style.getPropertyValue(GAP);

describe('the gutter the band lays its days out with, without subgrids (#1826)', () => {
  beforeEach(() => {
    layout.gap = 48;
    layout.rtl = false;
    layout.gridWidth = 1000;
    layOut();
  });

  it('is a percentage gutter measured between the first two days, either way round', async () => {
    subgrid.supported = false;
    const { grid } = await mount(3);
    expect(gapOf(grid)).toBe('48px');

    layout.rtl = true;
    layout.gap = 40;
    fire(grid);
    expect(gapOf(grid)).toBe('40px');
  });

  it('follows a new gutter on the next update, with no resize to tell it', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount(3);
    expect(gapOf(grid)).toBe('48px');

    // A wider gutter that leaves every size the observer watches as it was.
    layout.gap = 64;
    card.setConfig({
      entities: [ANNA],
      days_to_show: 3,
      view: 'grid',
      time_grid: { day_spacing: '7%' },
    });
    await card.updateComplete;
    const now = card.shadowRoot!.querySelector<HTMLElement>('.grid-container')!;
    expect(now.style.getPropertyValue('--calendar-card-grid-gap')).toBe('7%');
    expect(gapOf(now)).toBe('64px');
  });

  it('writes nothing again while the gutter stays the same', async () => {
    subgrid.supported = false;
    const { grid } = await mount(3);
    const set = vi.spyOn(grid.style, 'setProperty');
    fire(grid);
    fire(grid);
    expect(set.mock.calls.filter(([name]) => name === GAP)).toEqual([]);
    expect(gapOf(grid)).toBe('48px');
  });

  it('is no gutter with one day, which the band then needs none of', async () => {
    subgrid.supported = false;
    const { grid } = await mount(1, {
      day_spacing: '5%',
      axis_width: '48px',
      show_axis_labels: false,
    });
    expect(gapOf(grid)).toBe('0px');
  });

  it('is measured whatever the gutter is written as, and never below 0', async () => {
    subgrid.supported = false;
    // A percentage through a variable, which the gutter as written does not show.
    const variable = await mount(3, { day_spacing: 'var(--gap)' });
    expect(gapOf(variable.grid)).toBe('48px');
    document.body.replaceChildren();
    // The first card's events are cached by configuration.
    localStorage.clear();

    // A negative gutter the browser lays out as none, which the offset must then be too.
    layout.gap = 0;
    const negative = await mount(3, { day_spacing: 'calc(2px - 14px)' });
    expect(gapOf(negative.grid)).toBe('0px');
  });

  it("is read in the grid's own pixels under a scaled ancestor", async () => {
    subgrid.supported = false;
    const { grid } = await mount(3);
    // Drawn at 0.8 of its 1,000px: a 40px gap on screen is 50px in the grid.
    layout.gap = 40;
    layout.gridWidth = 800;
    fire(grid);
    expect(gapOf(grid)).toBe('50px');
  });

  it('is not read from a grid collapsed to no width, and comes back once it is drawn', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount(3);
    expect(gapOf(grid)).toBe('48px');

    // Under scaleX(0) every header collapses onto one line: no reading, and the band takes the
    // gutter as written until the next one.
    layout.gridWidth = 0;
    fire(grid);
    expect(gapOf(grid)).toBe('');

    // Revealed by the transform alone, which no resize reports: the next update reads again.
    layout.gridWidth = 1000;
    card.requestUpdate();
    await card.updateComplete;
    expect(gapOf(grid)).toBe('48px');
  });

  it('is not measured without a band', async () => {
    subgrid.supported = false;
    const { grid } = await mount(3, { day_spacing: '5%' }, [EVENTS[0]]);
    expect(grid.querySelector('.grid-allday-band')).toBeNull();
    fire(grid);
    expect(gapOf(grid)).toBe('');
  });

  it('is never written where the browser has subgrids', async () => {
    const { grid } = await mount(3);
    fire(grid);
    expect(gapOf(grid)).toBe('');
  });
});
