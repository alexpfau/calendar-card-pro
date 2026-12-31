import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import type * as Types from '../src/config/types';
import { measureEdges } from '../src/rendering/edge-fade';
import {
  PINNED_HEAD_HEIGHT_PROPERTY,
  PINNED_WEEK_ROW_HEIGHT_PROPERTY,
} from '../src/utils/head-pin';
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

/**
 * The rows pinned over a scrolling events area: a grid's head and its all-day band (D54, and
 * backlog item 402), a column view's day headers and a wide month's weekday names.
 *
 * Under a `card_height`, a `card_max_height`, a `max_height` or a Sections slot the events area
 * scrolls, and the dates scrolled away with what was under them. The card now marks what stays
 * `data-pinned`, which the stylesheet makes sticky, while the area scrolls and what stays takes at
 * most two thirds of it, and writes its height on the area for a scroll margin. Measured by a
 * resize observer, so a fake one stands in here, and the sizes it would read are stubbed: happy-dom
 * computes no layout. Chrome's and WebKit's side of it, that the rows stay in sight and nothing
 * shows through them, is recorded in the change that added it.
 */

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  _handleWidthMeasured(widthPx: number): void;
  requestUpdate(): void;
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];

  readonly observed: Element[] = [];
  disconnected = false;

  constructor(readonly callback: ResizeObserverCallback) {
    RecordingResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {
    this.disconnected = true;
  }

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
  { summary: 'Sports day', start: { date: '2026-06-18' }, end: { date: '2026-06-19' } },
];

const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  globalThis.ResizeObserver = originalResizeObserver;
  RecordingResizeObserver.instances = [];
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function mount(
  config: Record<string, unknown> = {},
  ready = '.grid-banner',
  events = EVENTS,
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({ entities: [ANNA], days_to_show: 3, view: 'grid', ...config });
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
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector(ready)).not.toBeNull());
  await card.updateComplete;
  return card;
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector)!;
const areaOf = (card: Card) => $(card, '.content-container');

/**
 * The observer watching the area for the pinned rows: the one that also watches `target`, and the
 * later of two, since the area's fade watches it and what it draws directly (`edge-fade.ts`).
 */
function pinObserver(card: Card, target: Element): RecordingResizeObserver {
  const found = RecordingResizeObserver.instances.filter(
    (observer) => observer.observed.includes(target) && observer.observed.includes(areaOf(card)),
  );
  expect(found.length, 'nothing observes the pinned rows').toBeGreaterThan(0);
  return found[found.length - 1];
}

/** Lays elements out at these heights, as a browser would report them. */
function heights(entries: Array<[Element, number]>): void {
  for (const [element, height] of entries) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ height } as DOMRect);
  }
}

/** Lays the area out: its visible height and the height of what it scrolls through. */
function area(card: Card, visible: number, content: number): HTMLElement {
  const element = areaOf(card);
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: visible });
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: content });
  return element;
}

const pinned = (element: Element) => element.getAttribute('data-pinned');
const margin = (card: Card) => areaOf(card).style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY);

describe('the grid head and band pinned over the hours (D54)', () => {
  it('pins both while they fit, the head alone past that, and nothing on a shorter card', async () => {
    const card = await mount({ card_max_height: '260px' });
    const head = $(card, '.grid-head');
    const band = $(card, '.grid-allday-row');
    const observer = pinObserver(card, head);

    // The head, the band's box, the grid they sit in and the area: each can change the answer.
    expect(observer.observed).toEqual([head, band, head.parentElement, areaOf(card)]);

    // The band's box spans the head's rows too: 99 tall over a 75 head is a 24 band. Together
    // 99 of 162 is under two thirds, the 300px card of backlog item 402, which #951 let go.
    heights([
      [head, 75],
      [band, 99],
    ]);
    area(card, 162, 460);
    observer.fire();
    expect(pinned(head)).toBe('');
    expect(pinned(band)).toBe('');
    expect(margin(card)).toBe('99px');

    // A taller band: the head stays alone and the band scrolls under it with the hours.
    heights([
      [head, 75],
      [band, 150],
    ]);
    observer.fire();
    expect(pinned(head)).toBe('alone');
    expect(pinned(band)).toBeNull();
    expect(margin(card)).toBe('75px');

    // Content that fits: nothing scrolls, so nothing pins, and the margin goes with it.
    area(card, 800, 800);
    observer.fire();
    expect(pinned(head)).toBeNull();
    expect(pinned(band)).toBeNull();
    expect(margin(card)).toBe('');

    // A head over two thirds of the area would leave a short card almost none of the hours.
    area(card, 100, 440);
    observer.fire();
    expect(pinned(head)).toBeNull();
    expect(pinned(band)).toBeNull();
  });

  it('pins nothing on a Day that fits at rest while its hours still rise into place', async () => {
    const card = await mount({ card_max_height: '260px', days_to_show: 1 }, '.grid-banner', [
      EVENTS[0],
      { summary: 'Sports day', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } },
    ]);
    const head = $(card, '.grid-head');
    const band = $(card, '.grid-allday-row');
    const observer = pinObserver(card, head);
    heights([
      [head, 75],
      [band, 99],
    ]);
    // As Month opens the day: the hours stand 200 px below where they rest, and the area's scroll
    // height takes that in, 560 where the day is 360 tall and fits its 400 at rest.
    let rise = 200;
    const style = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const real = style(element, pseudo);
      if (!element.classList.contains('grid-container') || !rise) return real;
      return new Proxy(real, {
        get: (target, key) => {
          if (key === 'transform') return `matrix(1, 0, 0, 1, 0, ${rise})`;
          const value = Reflect.get(target, key, target) as unknown;
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    });
    area(card, 400, 560);
    observer.fire();
    expect([pinned(head), pinned(band), margin(card)]).toEqual([null, null, '']);

    // Settled, it still fits: nothing to undo at the handoff.
    rise = 0;
    area(card, 400, 360);
    observer.fire();
    expect([pinned(head), pinned(band), margin(card)]).toEqual([null, null, '']);

    // A rise of a fraction of a pixel over a day exactly as tall as the area: the browser rounds
    // 420.6 to a whole 421, which is no overflow once the hours rest.
    rise = 20.6;
    area(card, 400, 421);
    observer.fire();
    expect([pinned(head), pinned(band), margin(card)]).toEqual([null, null, '']);

    // A Day that scrolls at rest pins through its rise too.
    rise = 200;
    area(card, 162, 660);
    observer.fire();
    expect([pinned(head), pinned(band), margin(card)]).toEqual(['', '', '99px']);
  });

  it('keeps the rule under the headers with them while there is no band', async () => {
    const card = await mount({ card_max_height: '260px' }, '.grid-event', [EVENTS[0]]);
    expect(card.shadowRoot!.querySelector('.grid-allday-band')).toBeNull();
    const head = $(card, '.grid-head');
    const band = $(card, '.grid-allday-row');
    // Without banners the band's box holds only that rule, 76 against a 75 head, however much
    // of the area the two take.
    heights([
      [head, 75],
      [band, 76],
    ]);
    area(card, 120, 460);
    pinObserver(card, head).fire();
    expect(pinned(head)).toBe('');
    expect(pinned(band)).toBe('');
    expect(margin(card)).toBe('76px');
  });

  it('keeps pinning a grid whose days come to scroll sideways', async () => {
    const card = await mount({
      card_max_height: '260px',
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 3 },
    });
    const head = $(card, '.grid-head');
    const band = $(card, '.grid-allday-row');
    const observer = pinObserver(card, head);
    // Too narrow for three days at min_day_width, so they scroll sideways (backlog item 663), in
    // the events area, which stays the one scroll container the rows can stick to.
    card._handleWidthMeasured(200);
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector('ha-card')!.classList.contains('days-scroll')).toBe(true);
    expect(head.parentElement!.style.overflowX).toBe('');
    expect(observer.disconnected).toBe(false);
    heights([
      [head, 75],
      [band, 99],
    ]);
    area(card, 162, 460);
    observer.fire();
    expect(pinned(head)).toBe('');
    expect(pinned(band)).toBe('');
    expect(margin(card)).toBe('99px');
  });

  it('lets go of the area, and its margin, once the grid is gone', async () => {
    const card = await mount({ card_max_height: '260px' });
    const head = $(card, '.grid-head');
    const observer = pinObserver(card, head);
    heights([
      [head, 75],
      [$(card, '.grid-allday-row'), 99],
    ]);
    area(card, 228, 800);
    observer.fire();
    expect(margin(card)).toBe('99px');

    card.setConfig({ entities: [ANNA], days_to_show: 3, view: 'list', card_max_height: '260px' });
    await card.updateComplete;

    expect(card.shadowRoot!.querySelector('.grid-head')).toBeNull();
    expect(observer.disconnected).toBe(true);
    expect(margin(card)).toBe('');
  });
});

describe('the rows pinned in the other layouts (backlog item 402)', () => {
  it("pins a column view's day headers by its tallest, while they fit", async () => {
    const card = await mount({ view: 'column', card_height: '300px' }, '.column-day-header');
    const grid = $(card, '.column-grid');
    const observer = pinObserver(card, grid);
    const headers = card.shadowRoot!.querySelectorAll('.day-column .column-day-header');
    expect(headers.length).toBe(3);
    heights(Array.from(headers, (header, index) => [header, 50 + index] as [Element, number]));
    area(card, 162, 320);
    observer.fire();
    expect(pinned(grid)).toBe('');
    expect(margin(card)).toBe('52px');

    area(card, 320, 320);
    observer.fire();
    expect(pinned(grid)).toBeNull();
    expect(margin(card)).toBe('');
  });

  it("pins a column view's whole band with lanes, the week numbers' row and the corner included", async () => {
    // Backlog item 729: with lanes the band under the dates stays with them, as List's row naming
    // the lanes does, so what decides whether it fits is the band's height, and the headers stay
    // under the week numbers by that row's height, the grid's first track.
    const card = await mount(
      { view: 'column', card_height: '300px', lanes: true, show_week_numbers: 'iso' },
      '.column-day-header',
    );
    const grid = $(card, '.column-grid.with-lanes');
    const band = $(card, '.column-grid.with-lanes > .lane-band');
    const observer = pinObserver(card, grid);
    const headers = card.shadowRoot!.querySelectorAll('.day-column .column-day-header');
    heights([[band, 91], ...Array.from(headers, (header) => [header, 56] as [Element, number])]);
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element === grid
        ? ({ gridTemplateRows: '24.5px 56px 120px' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    const week = () => areaOf(card).style.getPropertyValue(PINNED_WEEK_ROW_HEIGHT_PROPERTY);

    area(card, 162, 320);
    observer.fire();
    expect(pinned(grid)).toBe('');
    expect(margin(card)).toBe('91px');
    expect(week()).toBe('24.5px');

    // The band takes more than two thirds of the area, though the headers alone would not.
    area(card, 120, 320);
    observer.fire();
    expect(pinned(grid)).toBeNull();
    expect(margin(card)).toBe('');
    expect(week()).toBe('');
  });

  it("pins a wide month's weekday names while its weeks scroll", async () => {
    const card = await mount({ view: 'month', month: { card_height: '300px' } }, '.month-weekdays');
    const names = $(card, '.month-weekdays');
    expect(card.shadowRoot!.querySelector('.month-narrow')).toBeNull();
    const observer = pinObserver(card, names);
    heights([[names, 26]]);
    area(card, 162, 298);
    observer.fire();
    expect(pinned(names)).toBe('');
    expect(margin(card)).toBe('26px');

    // The rule the names draw under themselves stays with them: the fade begins past it.
    const month = areaOf(card);
    Object.defineProperty(month, 'clientWidth', { configurable: true, value: 900 });
    month.scrollTop = 60;
    measureEdges(month);
    expect(month.style.getPropertyValue('mask-image')).toContain('#000 27px, #0000 27px');
  });

  it('pins nothing in a narrow month or a list, which scroll as they are', async () => {
    const month = await mount(
      { view: 'month', month: { narrow_card_height: '300px', min_day_width: 80 } },
      '.month-weekdays',
    );
    for (const observer of RecordingResizeObserver.instances) {
      observer.callback(
        [{ contentRect: { width: 320 } } as unknown as ResizeObserverEntry],
        observer as unknown as ResizeObserver,
      );
    }
    await vi.waitFor(() => expect(month.shadowRoot!.querySelector('.month-narrow')).not.toBeNull());
    await month.updateComplete;
    const names = $(month, '.month-narrow > .month-weekdays');
    // The one that fits the weekdays' letters alone (`_month.syncWeekdays`).
    expect(
      RecordingResizeObserver.instances.filter(
        (observer) => observer.observed.includes(names) && !observer.disconnected,
      ),
    ).toHaveLength(1);
    expect(month.shadowRoot!.querySelector('[data-pinned]')).toBeNull();
    month.remove();

    const list = await mount({ view: 'list', card_height: '300px' }, '.event');
    expect(list.shadowRoot!.querySelector('[data-pinned]')).toBeNull();
    // The area's fade (`edge-fade.ts`), and the days it scrolls on through (`month-days.ts`).
    expect(
      RecordingResizeObserver.instances.filter(
        (observer) => observer.observed.includes(areaOf(list)) && !observer.disconnected,
      ),
    ).toHaveLength(2);
  });

  it('keeps what scrolls into view clear of the strip pinned at the area’s start', async () => {
    // Crammed, the days scroll under the hour axis (backlog item 663): the area's scroll padding
    // is the axis's width and the fade's beside it, 36px with a focus ring's room, so scrolling a
    // day's "+N more" or a focused control into view stops beside the axis rather than under it.
    const card = await mount({
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 3, axis_width: '128px' },
    });
    const padding = () => areaOf(card).style.getPropertyValue('scroll-padding');
    const wide = (content: number) => {
      for (const [name, value] of [
        ['clientWidth', 400],
        ['clientHeight', 300],
        ['scrollWidth', content],
      ] as const) {
        Object.defineProperty(areaOf(card), name, { configurable: true, value });
      }
    };
    const widthOf = (selector: string, width: number) =>
      vi.spyOn($(card, selector), 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
    expect(padding()).toBe('');

    card._handleWidthMeasured(200);
    await card.updateComplete;
    expect($(card, '.grid-container').classList.contains('axis-pinned')).toBe(true);
    widthOf('.grid-container > .grid-axis', 128);
    wide(700);
    card.requestUpdate();
    await card.updateComplete;
    expect(padding()).toBe('0px 36px 0px 164px');

    // With room for its days nothing is pinned, and nothing pads.
    card._handleWidthMeasured(1200);
    await card.updateComplete;
    wide(400);
    measureEdges(areaOf(card));
    expect(padding()).toBe('');

    // Columns' lane names, pinned the same way.
    card.setConfig({
      entities: [ANNA, { entity: 'calendar.ben', lane: 'Ben' }],
      days_to_show: 3,
      view: 'column',
      lanes: true,
      column: { min_days_fallback: 'cramp', min_days_to_show: 3 },
    });
    await card.updateComplete;
    card._handleWidthMeasured(480);
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector('ha-card')!.classList.contains('days-scroll')).toBe(true);
    widthOf('.column-grid.with-lanes > .lane-header', 72);
    wide(700);
    card.requestUpdate();
    await card.updateComplete;
    expect(padding()).toBe('0px 52px 0px 108px');

    // Over their days, on a narrower card, they are no strip.
    card._handleWidthMeasured(380);
    await card.updateComplete;
    card.requestUpdate();
    await card.updateComplete;
    expect($(card, '.lane-header').parentElement!.classList.contains('names-over')).toBe(true);
    expect(padding()).toBe('0px 52px 0px 36px');
  });

  it('draws no day in the card’s room at either side while Day Cards scroll sideways', async () => {
    const card = await mount(
      { view: 'column', column: { min_days_fallback: 'cramp', min_days_to_show: 3 } },
      '.column-grid',
    );
    card._handleWidthMeasured(200);
    await card.updateComplete;
    const area = areaOf(card);
    // What the stylesheet takes in of that room, for a wash and a countdown's dot.
    area.style.paddingInlineStart = '8px';
    area.style.paddingInlineEnd = '16px';
    for (const [name, value] of Object.entries({ clientWidth: 400, scrollWidth: 700 })) {
      Object.defineProperty(area, name, { value, configurable: true });
    }
    area.scrollLeft = 100;
    measureEdges(area);
    const across = area.style.getPropertyValue('mask-image');
    expect(across).toContain('#0000 8px, #000 8px, #000 8px, #0000 8px, #000 40px');
    expect(across).toContain('#0000 calc(100% - 16px), #000 calc(100% - 16px)');
    expect(across).toMatch(/#0000 calc\(100% - 16px\)\)$/);
    expect(area.style.scrollPadding).toBe('0px 52px 0px 44px');
  });
});
