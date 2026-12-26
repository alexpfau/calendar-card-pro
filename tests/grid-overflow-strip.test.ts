import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FROZEN_NOW } from './fixtures';
import type * as Types from '../src/config/types';
import * as Activation from '../src/rendering/activation';
import {
  OVERFLOW_STRIP_PX,
  type OverlapScale,
  countWidthPx,
  measureOverlapScale,
  overflowStripPct,
  titleWidthPx,
} from '../src/utils/grid-overflow-strip';

/**
 * What overlapping events are laid out by: the `+N` strip's width, and what a title and a count need.
 *
 * The scale is pixels the host measures off a day column; everything here is the pure conversion.
 * What it protects is a count such as `+3` in the label's font, so the expectations below are read
 * off the pixels a share draws, not off the formula: at the default 12px label the strip is 28px,
 * however wide the column is.
 */

const scale = (dayPx: number, labelPx = 12): OverlapScale => ({
  dayPx,
  minutePx: 0.4,
  titlePx: 14,
  labelPx,
  signPx: 7,
  digitPx: 6.6,
});

/** The pixels a share of a column draws. */
const drawn = (share: number, dayPx: number) => (share / 100) * dayPx;

describe('overflowStripPct', () => {
  it.each([
    ['a week column', 140],
    ['a three-day column', 380],
    ['a one-day card', 900],
  ])('draws the same 28px strip in %s', (_case, width) => {
    expect(OVERFLOW_STRIP_PX).toBe(28);
    expect(drawn(overflowStripPct(scale(width)), width)).toBeCloseTo(28, 9);
  });

  it('widens with a larger label, and never narrows below the default', () => {
    expect(drawn(overflowStripPct(scale(140, 18)), 140)).toBeCloseTo(42, 9);
    expect(drawn(overflowStripPct(scale(140, 10)), 140)).toBeCloseTo(28, 9);
  });
});

describe('what is needed to read', () => {
  it('is the whole count, digit by digit', () => {
    const widths = [1, 9, 10, 39, 100].map((count) => countWidthPx(scale(140), count));
    expect(widths).toEqual([18, 18, 25, 25, 31]);
  });

  it('is a letter and an ellipsis beside the avatar in a block of one line, else under it', () => {
    const [avatar, tall, line, low] = [1.22, 60, 24, 14];
    // Drawn in both engines: 53 to 55 px and 25 to 27 px at 14 px, 71 px and 31 to 33 px at 20 px.
    expect(titleWidthPx(14, line, avatar)).toBeGreaterThanOrEqual(55);
    expect(titleWidthPx(14, line, avatar)).toBeLessThan(57);
    expect(titleWidthPx(14, tall, avatar)).toBeCloseTo(32, 0);
    expect(titleWidthPx(20, 40, avatar)).toBeGreaterThanOrEqual(71);
    expect(titleWidthPx(14, line, 0)).toBeGreaterThanOrEqual(37);
    // A title larger than its block is drawn smaller, and needs no more than that.
    expect(titleWidthPx(26, 28, avatar)).toBeLessThan(titleWidthPx(26, 50, avatar));
    expect(titleWidthPx(40, low, avatar)).toBe(titleWidthPx(14, low, avatar));
  });
});

describe('measureOverlapScale', () => {
  const grid = (width?: number) => {
    const root = document.createElement('div');
    root.style.setProperty('--calendar-card-font-size-event', '14px');
    root.style.setProperty('--calendar-card-font-size-time', '12px');
    root.innerHTML = '<div class="grid-day-body"></div>';
    const body = root.firstElementChild!;
    if (width) Object.defineProperty(body, 'clientWidth', { value: width });
    Object.defineProperty(body, 'clientHeight', { value: 360 });
    // Computed styles resolve only for an attached element.
    document.body.appendChild(root);
    return root;
  };

  afterEach(() => document.body.replaceChildren());

  it('reports nothing for a grid that has not been laid out', () => {
    expect(measureOverlapScale(grid(), 900)).toBeNull();
    expect(measureOverlapScale(document.createElement('div'), 900)).toBeNull();
  });

  it('reads the column and the fonts, whatever the column holds, and leaves nothing in it', () => {
    const root = grid(140);
    const empty = measureOverlapScale(root, 900);
    expect(empty).toMatchObject({ dayPx: 140, minutePx: 0.4, titlePx: 14, labelPx: 12 });
    const body = root.querySelector('.grid-day-body')!;
    expect(body.childElementCount).toBe(0);
    body.innerHTML =
      '<div class="grid-event" data-grid-title-fit="compact"><span class="event-title" ' +
      'style="font-size: 9px">A</span></div><div class="grid-event grid-event-overflow">+3</div>';
    expect(measureOverlapScale(root, 900)).toEqual(empty);
  });
});

describe('the card', () => {
  interface Card extends HTMLElement {
    setConfig(config: Record<string, unknown>): void;
    hass: Types.Hass;
    readonly updateComplete: Promise<boolean>;
    requestUpdate(): void;
  }

  const event = (summary: string, start: string, end: string): Types.CalendarEventData => ({
    summary,
    start: { dateTime: `2026-06-18T${start}:00Z` },
    end: { dateTime: `2026-06-18T${end}:00Z` },
  });

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** The width the strip is drawn at, read off the emitted style attribute. */
  const stripWidth = (card: Card) =>
    /(?:^|;)\s*width:\s*calc\(([\d.]+)%/.exec(
      card.shadowRoot?.querySelector('.grid-event-overflow')?.getAttribute('style') ?? '',
    )?.[1];

  interface Sizes {
    day: number;
    hour: number;
    title: number;
  }

  /** Gives every day column its size and every font its own, as the page would. */
  const layOut = (sizes: Sizes, timeFont = () => 12) => {
    const own = (name: 'clientWidth' | 'clientHeight', of: () => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('grid-day-body') ? of() : 0;
      });
    own('clientWidth', () => sizes.day);
    own('clientHeight', () => 24 * sizes.hour);
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = computed(element, pseudo);
      const font = element.matches('.grid-scale-probe, .event-title') ? sizes.title : timeFont();
      return new Proxy(style, {
        get: (of, key) =>
          key === 'fontSize' ? `${font}px` : Reflect.get(of, key, of as unknown as object),
      });
    });
  };

  const PEOPLE = ['anna', 'ben', 'clara'];

  /** A day of Grid whose people have an avatar or none, and how often it draws. */
  const mountDay = async (
    events: Record<string, Types.CalendarEventData[]>,
    avatars: string,
    time_grid: Record<string, unknown> = {},
    options: Record<string, unknown> = {},
  ) => {
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      view: 'grid',
      start_date: '2026-06-18',
      days_to_show: 1,
      profiles: PEOPLE.map((name, index) => ({
        name,
        avatar: avatars[index] === 'A' ? 'A' : 'none',
        calendars: [`calendar.${name}`],
      })),
      time_grid,
      ...options,
    });
    card.hass = {
      states: {},
      locale: { language: 'en', time_format: '24' },
      callApi: vi.fn((_: string, path: string) =>
        Promise.resolve(events[/calendar\.(\w+)/.exec(path)![1]] ?? []),
      ),
      callService: vi.fn(),
    } as unknown as Types.Hass;
    const render = vi.spyOn(card as unknown as { render(): unknown }, 'render');
    document.body.appendChild(card);
    const inner = card as unknown as {
      _grid: { syncScales(): void };
      updateEvents(mode: string): Promise<void>;
    };
    /** Draws until nothing asks for another, and says how often that was; -1 for without end. */
    const settle = async () => {
      const from = render.mock.calls.length;
      for (let round = 0; round < 12; round++) {
        const before = render.mock.calls.length;
        await vi.advanceTimersByTimeAsync(20);
        await card.updateComplete;
        if (render.mock.calls.length === before) return before - from;
      }
      return -1;
    };
    const root = () => card.shadowRoot!;
    const shown = () => ({
      titles: [...root().querySelectorAll('.grid-event .event-title')].map((title) =>
        title.textContent!.trim(),
      ),
      counts: [...root().querySelectorAll('.grid-event-overflow-label')].map((label) =>
        label.textContent!.trim(),
      ),
    });
    await settle();
    return { card, root, settle, shown, inner };
  };

  it('draws the first of what overlaps in a column too narrow for more titles, once it is measured', async () => {
    const sizes = { day: 78, hour: 48, title: 14 };
    layOut(sizes);
    const { shown, settle, inner } = await mountDay(
      {
        anna: [
          event('Swimming', '09:00', '10:00'),
          event('Violin', '09:00', '10:00'),
          event('Choir', '09:00', '10:00'),
        ],
      },
      '---',
    );
    expect(shown()).toEqual({ titles: ['Swimming'], counts: ['+2'] });
    const at = async (day: number, hour: number) => {
      Object.assign(sizes, { day, hour });
      inner._grid.syncScales();
      await settle();
      return shown();
    };
    // A wider column shows them again.
    expect(await at(300, 48)).toMatchObject({ counts: [] });
    // 105 px is enough for three at a tall hour, not at 24 px.
    expect(await at(105, 48)).toMatchObject({ counts: [] });
    expect(await at(105, 24)).toEqual({ titles: ['Swimming', 'Violin'], counts: ['+1'] });
  });

  // The space a title needs was once read off the events the last draw left, so one hidden for want
  // of it changed the answer, and the card hid and showed it without end.
  it.each(['cascade', 'columns'])(
    'settles in two draws at every width, and draws the same however it came there (%s)',
    async (overlap_layout) => {
      let counted = 0;
      const sizes = { day: 200, hour: 24, title: 14 };
      layOut(sizes);
      for (const avatars of ['AAA', 'A--', '-A-', '---']) {
        for (const title of [14, 22]) {
          const events: Record<string, Types.CalendarEventData[]> = {
            anna: [event('Swimming', '09:00', '10:00')],
          };
          Object.assign(sizes, { day: 200, title });
          const time_grid = { overlap_layout };
          const day = await mountDay(events, avatars, time_grid);
          const arrives = async (name: string, end: string) => {
            events[name] = [event(name, '09:00', end)];
            await day.inner.updateEvents('reload');
            expect(await day.settle(), `${avatars} ${title}`).toBeGreaterThanOrEqual(0);
          };
          await arrives('ben', '09:45');
          await arrives('clara', '10:30');
          for (const to of [...Array(18).keys()].map(
            (step) => 40 + (step < 9 ? step : 17 - step) * 20,
          )) {
            const where = `${avatars} ${title}px at ${to}px`;
            sizes.day = to;
            day.inner._grid.syncScales();
            const draws = await day.settle();
            expect(draws, where).toBeGreaterThanOrEqual(0);
            expect(draws, where).toBeLessThanOrEqual(1);
            const resized = day.shown();
            if (resized.counts.length > 0) counted++;
            if (to % 60 === 0) {
              const fresh = await mountDay(events, avatars, time_grid);
              expect(fresh.shown(), where).toEqual(resized);
              fresh.card.remove();
            }
          }
          day.card.remove();
        }
      }
      expect(counted).toBeGreaterThan(30);
    },
    60_000,
  );

  it('keeps the keyboard’s focus on an event through the count it joins, and back', async () => {
    const sizes = { day: 300, hour: 48, title: 14 };
    layOut(sizes);
    const { root, settle, shown, inner } = await mountDay(
      {
        anna: ['Swimming', 'Violin', 'Choir'].map((name) => event(name, '09:00', '10:00')),
      },
      '---',
    );
    const focused = () => root().activeElement?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const at = async (day: number) => {
      sizes.day = day;
      inner._grid.syncScales();
      await settle();
    };
    const last = [...root().querySelectorAll<HTMLElement>('.grid-event')].find((block) =>
      block.textContent!.includes('Choir'),
    )!;
    last.focus();
    await at(78);
    expect(shown().counts).toEqual(['+2']);
    expect(focused()).toBe('+2');
    await at(300);
    expect(focused()).toContain('Choir');
    // From the count itself, the first event it stood for.
    (root().activeElement as HTMLElement).blur();
    await at(78);
    root().querySelector<HTMLElement>('button.grid-event-overflow-label')!.focus();
    await at(105);
    expect(focused()).toContain('Violin');
  });

  it.each([
    ['one for the cascade and one for the strip', 'cascade', 2],
    ['one for the strip alone where nothing cascades', 'columns', 1],
  ] as const)('puts in what it measures by at once: %s', async (_what, overlap_layout, boxes) => {
    layOut({ day: 120, hour: 48, title: 14 });
    const steps: string[] = [];
    const append = Node.prototype.appendChild;
    vi.spyOn(Node.prototype, 'appendChild').mockImplementation(function (this: Node, node) {
      if (
        (node as Element).matches?.('.grid-scale-probe') &&
        (this as Element).matches?.('.grid-day-body')
      )
        steps.push('in');
      return append.call(this, node) as never;
    });
    const remove = Element.prototype.remove;
    vi.spyOn(Element.prototype, 'remove').mockImplementation(function (this: Element) {
      if (this.matches('.grid-scale-probe')) steps.push('out');
      return remove.call(this);
    });
    const { card, settle } = await mountDay(
      { anna: [event('One', '09:00', '10:00'), event('Two', '09:00', '10:00')] },
      '---',
      { overlap_layout },
    );
    await vi.advanceTimersByTimeAsync(1000);
    steps.length = 0;
    card.requestUpdate();
    await settle();
    // Both are in before the first is read, which lays the page out, and out before the next draw.
    expect(steps).toEqual([...Array(boxes).fill('in'), ...Array(boxes).fill('out')]);
  });

  it('goes by a style that changed since the last draw, at the same size', async () => {
    const sizes = { day: 120, hour: 48, title: 14 };
    layOut(sizes);
    const { card, inner, settle } = await mountDay(
      { anna: [event('One', '09:00', '10:00'), event('Two', '09:00', '10:00')] },
      '---',
    );
    await settle();
    const read = () => (inner._grid as unknown as { overlaps: { scale: unknown } }).overlaps.scale;
    const before = JSON.stringify(read());
    sizes.title = 28;
    card.requestUpdate();
    await card.updateComplete;
    expect(JSON.stringify(read())).not.toBe(before);
  });

  it('measures the count again where only the page changes its font', async () => {
    const sizes = { day: 120, hour: 48, title: 14 };
    let clock = 16;
    layOut(sizes, () => clock);
    // What a browser reports as the text nobody sees takes another size.
    const heard: Array<() => void> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly _callback: ResizeObserverCallback) {}
        observe(target: Element): void {
          if (!target.matches('ha-card > .grid-scale-probe')) return;
          heard.push(() => this._callback([], this as unknown as ResizeObserver));
        }
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const many = Array.from({ length: 40 }, (_, at) => event(`Event ${at}`, '09:00', '10:00'));
    const { root, settle } = await mountDay({ anna: many }, '---', {
      time_font_size: 'var(--clock, 16px)',
    });
    const width = () => root().querySelector<HTMLElement>('.grid-event-overflow')!.style.width;
    const before = width();
    clock = 24;
    expect(heard).toHaveLength(1);
    heard[0]();
    vi.advanceTimersToNextFrame();
    expect(await settle()).toBeGreaterThanOrEqual(0);
    expect(Number.parseFloat(width().replace('calc(', ''))).toBeGreaterThan(
      Number.parseFloat(before.replace('calc(', '')) * 1.3,
    );
  });

  it('goes back to the very event among two that read alike', async () => {
    const sizes = { day: 300, hour: 48, title: 14 };
    layOut(sizes);
    const alike = (uid: string) => ({ ...event('Alternative', '09:00', '10:21'), uid });
    const { root, settle, shown, inner } = await mountDay(
      { anna: [event('Main', '09:00', '10:44'), alike('river'), alike('tree')] },
      '---',
    );
    const focused = () => Activation.tapTargetOn(root().activeElement)?.event._source?.uid;
    const at = async (day: number) => {
      sizes.day = day;
      inner._grid.syncScales();
      await settle();
    };
    for (const uid of ['tree', 'river']) {
      [...root().querySelectorAll<HTMLElement>('.grid-event')]
        .find((block) => Activation.tapTargetOn(block)?.event._source?.uid === uid)!
        .focus();
      await at(78);
      expect(shown().counts).toEqual(['+2']);
      expect(root().activeElement?.matches('.grid-event-overflow-label')).toBe(true);
      await at(300);
      expect(focused()).toBe(uid);
    }
  });

  it('leaves the focus of a count that goes on its day where no event takes it', async () => {
    const sizes = { day: 78, hour: 48, title: 14 };
    layOut(sizes);
    const events = {
      anna: ['Swimming', 'Violin', 'Choir'].map((name) => event(name, '09:00', '10:00')),
    };
    const none = { action: 'none' };
    const { root, settle, shown, inner } = await mountDay(
      events,
      '---',
      {},
      { event_tap_action: none, event_hold_action: none, days_to_show: 2 },
    );
    const count = () => root().querySelector<HTMLElement>('button.grid-event-overflow-label')!;
    const onDate = () => new Date(Activation.dayAddOn(root().activeElement) ?? NaN).getDate();
    const at = async (day: number) => {
      sizes.day = day;
      inner._grid.syncScales();
      await settle();
    };
    count().focus();
    await at(300);
    expect(shown().counts).toEqual([]);
    expect(onDate()).toBe(18);
    // Its events going leaves it the same way.
    await at(78);
    count().focus();
    events.anna = events.anna.slice(0, 1);
    await inner.updateEvents('reload');
    await settle();
    expect(onDate()).toBe(18);
    // Focus elsewhere on the page is left alone.
    events.anna = [
      ...events.anna,
      event('Violin', '09:00', '10:00'),
      event('Choir', '09:00', '10:00'),
    ];
    await inner.updateEvents('reload');
    await settle();
    count().focus();
    const beside = document.body.appendChild(document.createElement('button'));
    beside.focus();
    await at(300);
    expect(document.activeElement).toBe(beside);
  });

  // The unit tests above call the pieces; this is what decides whether the measurement
  // reaches the layout at all. Without it the strip stays at its unmeasured quarter in every
  // card, and nothing else in the suite would notice.
  it.each(['cascade', 'columns'])(
    'measures the strip it drew and draws the grid again with it (%s)',
    async (overlapLayout) => {
      // happy-dom lays nothing out, so give every day column a width and the label a font.
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('grid-day-body') ? 400 : 0;
      });
      const computed = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = computed(element, pseudo);
        return element.closest('.grid-scale-probe')
          ? ({ ...style, fontSize: '12px' } as CSSStyleDeclaration)
          : style;
      });

      const card = document.createElement('calendar-card-pro-dev') as Card;
      card.setConfig({
        view: 'grid',
        entities: ['calendar.anna'],
        start_date: '2026-06-18',
        days_to_show: 1,
        time_grid: { max_simultaneous_events: 1, overlap_layout: overlapLayout },
      });
      card.hass = {
        states: {},
        locale: { language: 'en', time_format: '24' },
        callApi: vi
          .fn()
          .mockResolvedValue([
            event('Workshop', '09:00', '12:00'),
            event('Call', '09:10', '10:00'),
          ]),
        callService: vi.fn(),
      };
      // Mounting with hass set is what fetches, as it is in a dashboard.
      document.body.appendChild(card);

      // 28px of a 400px column: the event beside it keeps 93% of the width, not 75%.
      await vi.waitFor(() => expect(Number(stripWidth(card))).toBeCloseTo(7, 9));
      // ...and the redraw measured the same and stopped there.
      expect(await card.updateComplete).toBe(true);
      expect(Number(stripWidth(card))).toBeCloseTo(7, 9);
    },
  );
});
