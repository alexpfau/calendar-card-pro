import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { declarations } from './helpers/css-declarations';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../src/utils/head-pin';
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
 * before 117. There the head, the all-day band's box and the band each repeat the grid's columns,
 * the axis track as the card measures it on the grid, and the band's box stands under the head, so
 * pinned with it the band stays the head's height down.
 *
 * Nothing here lays anything out: happy-dom computes no layout and runs no `@supports`. How it
 * draws was measured in WebKit with subgrid made unknown to it, and is recorded in the change that
 * added it. What this file holds is that the fallback is in the card's stylesheet as written, and
 * that the card writes the axis track and the band's offset there and nowhere else.
 */

const FALLBACK = '@supports not (grid-template-columns: subgrid)';

describe('the stylesheet without subgrids (#1826)', () => {
  it('gives the boxes the gutter and puts the band under the head, under the feature they need', () => {
    const all = declarations(cardStyles.cssText);
    const fallback = all
      .filter((d) => d.at.includes(FALLBACK))
      .map(({ at, selectors, property, value }) => ({ at, selectors, property, value }));
    expect(fallback).toEqual([
      {
        at: [FALLBACK],
        selectors: ['.grid-head', '.grid-allday-row', '.grid-allday-row > .grid-allday-band'],
        property: 'column-gap',
        value: 'var(--calendar-card-grid-gap, 0px)',
      },
      // Named, so the corner over a crammed grid's axis, spanning 1 / -1, covers both.
      {
        at: [FALLBACK],
        selectors: ['.grid-head'],
        property: 'grid-template-rows',
        value: 'auto auto',
      },
      {
        at: [FALLBACK],
        selectors: ['.grid-allday-row'],
        property: 'grid-row',
        value: '3',
      },
      {
        at: [FALLBACK],
        selectors: ['.grid-allday-row[data-pinned]'],
        property: 'top',
        value: 'var(--calendar-card-grid-band-top, 0px)',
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

    // The offset wins over the pinned rows' own top, which it follows in the sheet.
    const tops = all.filter(
      (d) => d.property === 'top' && d.selectors.includes('.grid-allday-row[data-pinned]'),
    );
    expect(tops.map((d) => d.at.includes(FALLBACK))).toEqual([false, true]);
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

  unobserve(target: Element): void {
    const index = this.observed.indexOf(target);
    if (index !== -1) this.observed.splice(index, 1);
  }

  disconnect(): void {
    this.observed.length = 0;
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
  { summary: 'Sports day', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } },
];
const AXIS = '--calendar-card-grid-axis-px';
const BAND_TOP = '--calendar-card-grid-band-top';
const originalResizeObserver = globalThis.ResizeObserver;

/** How wide the events area is laid out. */
const AREA_PX = 972;

/**
 * A gutter as the browser resolves it in the events area: as a column gap, where a value that
 * resolves to nothing is the initial \`normal\`, 0, and as a width, where it is \`auto\`, the whole area.
 */
function resolveGutter(written: string, as: 'gap' | 'width'): string {
  if (written === '5%') return '48.6px';
  if (written.startsWith('var(--missing')) return as === 'gap' ? '0px' : `${AREA_PX}px`;
  return written;
}

/**
 * The grid's columns as the browser resolves them, and a gutter in the events area
 * (`_readGutter`); happy-dom resolves neither.
 */
const layout = {
  columns: '41.5px 300px 300px 300px',
  columnReads: 0,
  gutter: resolveGutter,
  probes: 0,
};

/** A box the card lays something out in, unseen: no class, hidden or in a hidden box. */
const isHiddenBox = (element: Element | null | undefined): element is HTMLElement =>
  element instanceof HTMLElement &&
  element.classList.length === 0 &&
  element.style.visibility === 'hidden';

/** A column of the hidden grid, or a box given a width in a hidden box. */
function isProbeChild(element: HTMLElement): boolean {
  const parent = element.parentElement;
  return isHiddenBox(parent) && (parent.style.display === 'grid' || element.style.width !== '');
}

/** The box the card lays a gutter out in: a hidden grid and its second column, or a width in a hidden box. */
const isGutterProbe = (element: Element): boolean =>
  element instanceof HTMLElement &&
  element.classList.length === 0 &&
  ((isHiddenBox(element) && element.style.display === 'grid') ||
    isProbeChild(element as HTMLElement));

/** What width a gutter probe lays out at. */
function probeWidth(element: HTMLElement): string {
  layout.probes += 1;
  const room = element.style.display === 'grid' ? element : element.parentElement!;
  if (room.style.display !== 'grid') return layout.gutter(element.style.width, 'width');
  const gap = Number.parseFloat(layout.gutter(room.style.columnGap, 'gap'));
  return element === room ? `${AREA_PX}px` : `${AREA_PX - Math.max(0, gap)}px`;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  layout.columns = '41.5px 300px 300px 300px';
  layout.columnReads = 0;
  layout.gutter = resolveGutter;
  layout.probes = 0;
  // The events area as laid out; happy-dom lays out nothing, and a gutter is resolved only where it is.
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')!;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('content-container') ? AREA_PX : width.get!.call(this);
  });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (isGutterProbe(element)) {
      const width = probeWidth(element as HTMLElement);
      return new Proxy(style, {
        get: (target, property) => (property === 'width' ? width : Reflect.get(target, property)),
      });
    }
    if (!(element as Element).classList?.contains('grid-container')) return style;
    return new Proxy(style, {
      get(target, property) {
        if (property === 'gridTemplateColumns') {
          layout.columnReads += 1;
          return layout.columns;
        }
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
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
  config: Record<string, unknown> = {},
  events = EVENTS,
): Promise<{ card: Card; grid: HTMLElement }> {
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
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector('.grid-event')).not.toBeNull());
  await card.updateComplete;
  return { card, grid: card.shadowRoot!.querySelector<HTMLElement>('.grid-container')! };
}

/** The observer watching the grid for the pinned rows. */
function observerOf(grid: HTMLElement): RecordingResizeObserver {
  const found = RecordingResizeObserver.instances.filter((o) => o.observed.includes(grid));
  expect(found.length, 'nothing observes the grid').toBeGreaterThan(0);
  return found[found.length - 1];
}

const axisOf = (grid: HTMLElement) => grid.style.getPropertyValue(AXIS);

describe('the axis track the boxes repeat, without subgrids (#1826)', () => {
  it("is the grid's own, as the browser resolved it, and follows it", async () => {
    subgrid.supported = false;
    const { grid } = await mount();
    expect(axisOf(grid)).toBe('41.5px');

    layout.columns = '52px 296px 296px 296px';
    observerOf(grid).fire();
    expect(axisOf(grid)).toBe('52px');
  });

  it('follows new axis labels on the next update, with no resize to tell it', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount();
    layout.columns = '60px 290px 290px 290px';
    card.requestUpdate();
    await card.updateComplete;
    expect(axisOf(grid)).toBe('60px');
  });

  it('writes nothing again while the track stays the same', async () => {
    subgrid.supported = false;
    const { grid } = await mount();
    const set = vi.spyOn(grid.style, 'setProperty');
    observerOf(grid).fire();
    observerOf(grid).fire();
    expect(set.mock.calls.filter(([name]) => name === AXIS)).toEqual([]);
  });

  it('is taken away while the grid is not laid out, and comes back once it is', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount();
    expect(axisOf(grid)).toBe('41.5px');

    // Not laid out, the browser gives the template back as written.
    layout.columns = 'max-content repeat(3, minmax(0px, 1fr))';
    observerOf(grid).fire();
    expect(axisOf(grid)).toBe('');

    layout.columns = '41.5px 300px 300px 300px';
    card.requestUpdate();
    await card.updateComplete;
    expect(axisOf(grid)).toBe('41.5px');
  });

  it('is never written where the browser has subgrids', async () => {
    const { grid } = await mount();
    observerOf(grid).fire();
    expect(axisOf(grid)).toBe('');
  });

  it("is watched on the axis itself, which a late font widens and nothing else that's watched", async () => {
    subgrid.supported = false;
    const { grid } = await mount();
    const axis = grid.querySelector(':scope > .grid-axis');
    expect(axis).not.toBeNull();
    expect(observerOf(grid).observed).toContain(axis);
  });

  it('is not measured for an axis width in pixels, which the boxes take as written', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount({ time_grid: { axis_width: '48px' } });
    observerOf(grid).fire();
    card.requestUpdate();
    await card.updateComplete;
    expect(layout.columnReads).toBe(0);
    expect(axisOf(grid)).toBe('');
    const head = grid.querySelector<HTMLElement>(':scope > .grid-head')!;
    expect(head.style.gridTemplateColumns).toMatch(/^48px /);
    expect(observerOf(grid).observed).not.toContain(grid.querySelector(':scope > .grid-axis'));
  });
});

/**
 * Without subgrids, and with them wherever the gutter isn't written in plain pixels: WebKit hands a
 * percentage on to a subgrid as no gutter, and days that slide resolve it against all of them.
 */
describe.each([
  ['without subgrids (#1826)', false],
  ['with subgrids', true],
])('the gutter, %s', (_name, supported) => {
  const GAP_PX = '--calendar-card-grid-gap-px';

  it('is resolved once, in pixels, and the grid and every box take that', async () => {
    subgrid.supported = supported;
    const { grid } = await mount({ time_grid: { day_spacing: '5%' } });
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('48.6px');
    expect(grid.style.columnGap).toBe('var(--calendar-card-grid-gap-px, 5%)');
    expect(grid.style.getPropertyValue('--calendar-card-grid-gap')).toBe(
      'var(--calendar-card-grid-gap-px, 5%)',
    );
  });

  it('updates from the probe alone when a theme changes the gutter, and releases it on removal', async () => {
    subgrid.supported = supported;
    layout.gutter = () => '12px';
    const { card, grid } = await mount({ time_grid: { day_spacing: 'var(--theme-gap)' } });
    const observer = observerOf(grid);
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('12px');

    layout.gutter = () => '24px';
    // Only the second track changes width; the previously observed boxes stay the same.
    const probe = observer.observed.find(
      (target) => target instanceof HTMLElement && isProbeChild(target),
    ) as HTMLElement | undefined;
    expect(probe).toBeDefined();
    observer.fire();
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('24px');
    expect(probe!.parentElement!.parentElement).toBe(grid.closest('.content-container'));

    card.remove();
    expect(probe!.isConnected).toBe(false);
    expect(observer.observed).not.toContain(probe);
  });

  it('releases the probe when a pixel gutter replaces a non-literal gutter', async () => {
    subgrid.supported = supported;
    const { card, grid } = await mount({ time_grid: { day_spacing: '5%' } });
    const observer = observerOf(grid);
    const probe = observer.observed.find(
      (target) => target instanceof HTMLElement && isProbeChild(target),
    ) as HTMLElement | undefined;
    expect(probe).toBeDefined();
    expect(probe!.isConnected).toBe(true);

    card.setConfig({
      entities: [ANNA],
      days_to_show: 3,
      view: 'grid',
      time_grid: { day_spacing: '12px' },
    });
    await card.updateComplete;
    expect(grid.style.columnGap).toBe(
      supported ? '12px' : 'var(--calendar-card-grid-gap-px, 12px)',
    );
    expect(grid.style.getPropertyValue(GAP_PX)).toBe(supported ? '' : '12px');
    expect(probe!.isConnected).toBe(false);
    expect(observer.observed).not.toContain(probe);
  });

  it('follows a new width of the events area, and is at least 0', async () => {
    subgrid.supported = supported;
    const { grid } = await mount({ time_grid: { day_spacing: '5%' } });
    layout.gutter = () => '30px';
    observerOf(grid).fire();
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('30px');
    layout.gutter = () => '-4px';
    observerOf(grid).fire();
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('0px');
  });

  it('is 0 where it resolves to nothing, as a column gap is, never the width of the area', async () => {
    subgrid.supported = supported;
    const { grid } = await mount({ time_grid: { day_spacing: 'var(--missing)' } });
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('0px');
  });

  it('follows a new gutter on the next update, with no resize to tell it', async () => {
    subgrid.supported = false;
    layout.gutter = (written) => (written === '7%' ? '64px' : '48px');
    const { card, grid } = await mount({ time_grid: { day_spacing: '5%' } });
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('48px');
    card.setConfig({
      entities: [ANNA],
      days_to_show: 3,
      view: 'grid',
      time_grid: { day_spacing: '7%' },
    });
    await card.updateComplete;
    const now = card.shadowRoot!.querySelector<HTMLElement>('.grid-container')!;
    expect(now.style.getPropertyValue(GAP_PX)).toBe('64px');
  });

  it('writes nothing again while it stays the same', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount({ time_grid: { day_spacing: '5%' } });
    const set = vi.spyOn(grid.style, 'setProperty');
    observerOf(grid).fire();
    card.requestUpdate();
    await card.updateComplete;
    expect(set.mock.calls.filter(([name]) => name === GAP_PX)).toEqual([]);
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('48.6px');
  });

  it('is resolved whatever it is written as: through a variable, or a sum below 0', async () => {
    subgrid.supported = false;
    layout.gutter = (written) => (written === 'var(--gap)' ? '48px' : '-12px');
    const variable = await mount({ time_grid: { day_spacing: 'var(--gap)' } });
    expect(variable.grid.style.getPropertyValue(GAP_PX)).toBe('48px');
    document.body.replaceChildren();
    // The first card's events are cached by configuration.
    localStorage.clear();
    const negative = await mount({ time_grid: { day_spacing: 'calc(2px - 14px)' } });
    expect(negative.grid.style.getPropertyValue(GAP_PX)).toBe('0px');
  });

  it.each([1, 3])(
    'is the same for every box at %i days, with all-day events and without',
    async (days) => {
      subgrid.supported = false;
      for (const events of [EVENTS, [EVENTS[0]]]) {
        const { grid } = await mount(
          {
            days_to_show: days,
            time_grid: { day_spacing: '5%', axis_width: '48px', show_axis_labels: false },
          },
          events,
        );
        expect(grid.style.getPropertyValue(GAP_PX)).toBe('48.6px');
        const boxes = grid.querySelectorAll<HTMLElement>(
          '.grid-head, .grid-allday-row, .grid-allday-band',
        );
        expect(boxes).toHaveLength(events.length + 1);
        for (const box of boxes) {
          expect(box.style.gridTemplateColumns).toBe(grid.style.gridTemplateColumns);
        }
        document.body.replaceChildren();
        localStorage.clear();
      }
    },
  );

  it("is in the grid's own pixels under a scaled ancestor", async () => {
    subgrid.supported = false;
    const { card, grid } = await mount({ time_grid: { day_spacing: '5%' } });
    // Drawn at 0.8 of its size: what is on screen says nothing of the grid's own pixels.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, 0, 0.8 * (isProbeChild(this) ? AREA_PX - 48.6 : AREA_PX), 0);
    });
    observerOf(grid).fire();
    card.requestUpdate();
    await card.updateComplete;
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('48.6px');
  });

  it('is not read while the card has no width, and comes back once it is drawn', async () => {
    subgrid.supported = false;
    const { card, grid } = await mount({ time_grid: { day_spacing: '5%' } });
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(0);
    observerOf(grid).fire();
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('');
    width.mockReturnValue(AREA_PX);
    card.requestUpdate();
    await card.updateComplete;
    expect(grid.style.getPropertyValue(GAP_PX)).toBe('48.6px');
  });

  it.each(['12px', '.5px'])(
    'is taken as written in pixels, laying nothing out, however often the card updates: %s',
    async (gutter) => {
      subgrid.supported = supported;
      const { card, grid } = await mount({ time_grid: { day_spacing: gutter } });
      for (let at = 0; at < 5; at += 1) {
        card.requestUpdate();
        await card.updateComplete;
      }
      expect(grid.style.getPropertyValue(GAP_PX)).toBe(supported ? '' : gutter);
      expect(layout.probes).toBe(0);
    },
  );

  it('places the day rules, which would otherwise resolve a percentage against their day', async () => {
    subgrid.supported = supported;
    const { grid } = await mount({
      time_grid: { day_spacing: '5%' },
      week_separator_width: '3px',
      days_to_show: 7,
    });
    expect(grid.querySelector<HTMLElement>('.grid-separator')!.style.marginInlineStart).toMatch(
      /^calc\(-0\.5 \* \(var\(--calendar-card-grid-gap-px, 5%\) \+ \d+px\)\)$/,
    );
  });
});

describe('a gutter in pixels, with subgrids', () => {
  it.each(['12px', '0.5px', '.5px', '+12px', '1e1px', '12PX'])(
    'is left in the markup as written, day rules included, with nothing laid out or written: %s',
    async (gutter) => {
      const { card, grid } = await mount({
        time_grid: { day_spacing: gutter },
        week_separator_width: '3px',
        days_to_show: 7,
      });
      // The markup writes its own style again with each update, and nothing beside it.
      const set = vi.spyOn(grid.style, 'setProperty');
      observerOf(grid).fire();
      card.requestUpdate();
      await card.updateComplete;
      expect(set.mock.calls.filter(([name]) => /-px$|gutter/.test(name))).toEqual([]);
      expect([layout.probes, layout.columnReads]).toEqual([0, 0]);
      expect(grid.style.columnGap).toBe(gutter);
      expect(grid.getAttribute('style')).not.toMatch(/grid-gap-px|grid-gutter|grid-axis-px/);
      const { marginInlineStart } = grid.querySelector<HTMLElement>('.grid-separator')!.style;
      expect(marginInlineStart.startsWith(`calc(-0.5 * (${gutter} + `), marginInlineStart).toBe(
        true,
      );
    },
  );
});

/** Lays elements out at these heights, as a browser would report them. */
function heights(entries: Array<[Element, number]>): void {
  for (const [element, height] of entries) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ height } as DOMRect);
  }
}

describe('the band pinned under the head, without subgrids (#1826)', () => {
  async function pinnedCard(): Promise<{
    grid: HTMLElement;
    head: HTMLElement;
    band: HTMLElement;
    area: HTMLElement;
  }> {
    const { grid } = await mount({ card_max_height: '260px' });
    const head = grid.querySelector<HTMLElement>(':scope > .grid-head')!;
    const band = grid.querySelector<HTMLElement>(':scope > .grid-allday-row')!;
    const area = grid.closest<HTMLElement>('.content-container')!;
    Object.defineProperty(area, 'clientHeight', { configurable: true, value: 162 });
    Object.defineProperty(area, 'scrollHeight', { configurable: true, value: 460 });
    return { grid, head, band, area };
  }

  it('stands the head tall under it, the head on a ground of its own', async () => {
    subgrid.supported = false;
    const { grid, head, band, area } = await pinnedCard();
    // The band's box holds only its own row there: 24 under a 75 head.
    heights([
      [head, 75],
      [band, 24],
    ]);
    observerOf(grid).fire();
    expect(head.getAttribute('data-pinned')).toBe('alone');
    expect(band.getAttribute('data-pinned')).toBe('');
    expect(grid.style.getPropertyValue(BAND_TOP)).toBe('75px');
    expect(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY)).toBe('99px');

    // A taller band scrolls under the head alone, and its offset goes.
    heights([
      [head, 75],
      [band, 75],
    ]);
    observerOf(grid).fire();
    expect(head.getAttribute('data-pinned')).toBe('alone');
    expect(band.getAttribute('data-pinned')).toBeNull();
    expect(grid.style.getPropertyValue(BAND_TOP)).toBe('');
  });

  it('is pinned as before where the browser has subgrids', async () => {
    const { grid, head, band, area } = await pinnedCard();
    // The band's box spans the head's rows there: 99 tall over a 75 head.
    heights([
      [head, 75],
      [band, 99],
    ]);
    observerOf(grid).fire();
    expect(head.getAttribute('data-pinned')).toBe('');
    expect(band.getAttribute('data-pinned')).toBe('');
    expect(grid.style.getPropertyValue(BAND_TOP)).toBe('');
    expect(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY)).toBe('99px');
  });
});
