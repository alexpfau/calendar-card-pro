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

async function mount(days: number): Promise<{ card: Card; grid: HTMLElement }> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({ entities: [ANNA], days_to_show: days, view: 'grid' });
  card.hass = {
    states: {
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: {} },
    } as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async () => EVENTS),
    callService: vi.fn(),
    callWS: vi.fn(async () => undefined),
    localize: () => '',
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector('.grid-banner')).not.toBeNull());
  await card.updateComplete;
  return { card, grid: card.shadowRoot!.querySelector<HTMLElement>('.grid-container')! };
}

/** Lays elements out across these spans, as a browser would report them. */
function spans(entries: Array<[Element, number, number]>): void {
  for (const [element, left, right] of entries) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
      left,
      right,
      height: 0,
    } as DOMRect);
  }
}

function fire(grid: HTMLElement): void {
  const observer = RecordingResizeObserver.instances.find((o) => o.observed.includes(grid));
  expect(observer, 'nothing observes the grid').toBeDefined();
  observer!.fire();
}

const headers = (grid: HTMLElement) =>
  Array.from(grid.querySelectorAll(':scope > .grid-head > .grid-day-header'));

describe('the gutter the band lays its days out with, without subgrids (#1826)', () => {
  it('is measured between the first two days, either way round', async () => {
    subgrid.supported = false;
    const { grid } = await mount(3);
    const [first, second] = headers(grid);
    // A 5% gutter on a 960px grid, which the band would resolve against its own narrower width.
    spans([
      [first, 96, 384],
      [second, 432, 720],
    ]);
    fire(grid);
    expect(grid.style.getPropertyValue(GAP)).toBe('48px');

    // Right to left: the second day sits left of the first.
    spans([
      [first, 576, 864],
      [second, 240, 528],
    ]);
    fire(grid);
    expect(grid.style.getPropertyValue(GAP)).toBe('48px');
  });

  it('is measured from the axis with one day', async () => {
    subgrid.supported = false;
    const { grid } = await mount(1);
    expect(headers(grid)).toHaveLength(1);
    spans([
      [headers(grid)[0], 96, 960],
      [grid.querySelector(':scope > .grid-axis')!, 0, 48],
    ]);
    fire(grid);
    expect(grid.style.getPropertyValue(GAP)).toBe('48px');
  });

  it('is never written where the browser has subgrids', async () => {
    const { grid } = await mount(3);
    const [first, second] = headers(grid);
    spans([
      [first, 96, 384],
      [second, 432, 720],
    ]);
    fire(grid);
    expect(grid.style.getPropertyValue(GAP)).toBe('');
  });
});
