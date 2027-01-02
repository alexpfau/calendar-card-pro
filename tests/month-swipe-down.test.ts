/**
 * Full Month turning up and down (backlog item 1066). The month change slides the whole month up or
 * down, whatever turns it: a finger up or down, one sideways, or the arrows. A finger up or down on
 * the weeks turns it as well only on a card that scrolls on its own, which has a height of its own,
 * fills a panel view or is at full size; a card that grows with the page leaves that to the page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import '../src/calendar-card-pro';
import { isPhone } from '../src/utils/media';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  layout?: string;
  updateEvents(force?: boolean): Promise<void>;
  updateComplete: Promise<boolean>;
  setPreviewFullSize(full: boolean): void;
  readonly _month: { readonly drawnMode: string };
  readonly _pages: { readonly pageRequested: string | null; readonly pageShown: string | null };
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];
  readonly targets: Element[] = [];
  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {}
}

const hass = (): Types.Hass =>
  ({
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { friendly_name: 'Anna' },
      },
    },
    language: 'en',
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: {},
    themes: { darkMode: false },
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: () => Promise.resolve([]),
  }) as unknown as Types.Hass;

interface Asked {
  readonly element: Element;
  readonly keyframes: Keyframe[];
}
let asked: Asked[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  RecordingResizeObserver.instances = [];
  asked = [];
  // Weeks of 60 px, one under another.
  const box = Element.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (!this.matches('.month-week')) return box.call(this);
    return new DOMRect(0, 60 * [...this.parentElement!.children].indexOf(this), 800, 60);
  });
  vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
    this: HTMLElement,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
  ) {
    asked.push({ element: this, keyframes: keyframes as Keyframe[] });
    return { cancel: vi.fn(), finished: Promise.resolve() } as unknown as Animation;
  });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = async (card: CardUnderTest) => {
  for (let round = 0; round < 3; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
};

/** A Full Month card, `rest` over a card of its own height unless it says otherwise. */
async function mount(rest: Record<string, unknown> = {}, layout?: string): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (layout) card.layout = layout;
  card.setConfig({
    config_version: 8,
    view: 'month',
    first_day_of_week: 'monday',
    card_height: '600px',
    toolbar: { show: true, navigation: true },
    profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    ...rest,
  });
  card.hass = hass();
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  for (const observer of RecordingResizeObserver.instances) {
    observer.callback([{ contentRect: { width: 900 } }]);
  }
  await settle(card);
  expect(card._month.drawnMode).toBe('full_month');
  return card;
}

const find = (card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(selector)!;
const haCard = (card: CardUnderTest) => find(card, 'ha-card');
const weeks = (card: CardUnderTest) => find(card, '.month-container');
const content = (card: CardUnderTest) => find(card, '.content-container');

function pointer(target: Element, type: string, x: number, y: number): void {
  const ev = new Event(type, { bubbles: true, composed: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: 1,
      pointerType: 'touch',
      button: 0,
      isPrimary: true,
      clientX: x,
      clientY: y,
    }),
  );
}

/** A finger down on `target` at (400, 300), moving by `by` in a few steps, and lifting there. */
async function swipe(card: CardUnderTest, target: Element, by: [number, number]): Promise<void> {
  pointer(target, 'pointerdown', 400, 300);
  for (const step of [0.25, 0.5, 0.75, 1]) {
    pointer(target, 'pointermove', 400 + by[0] * step, 300 + by[1] * step);
  }
  pointer(target, 'pointerup', 400 + by[0], 300 + by[1]);
  await settle(card);
}

/**
 * Which way the month turned to slides in, once the frame is over that it is painted in; undefined where it
 * doesn't. The days as a whole never move.
 */
const slides = async (card: CardUnderTest): Promise<'up' | 'down' | undefined> => {
  await vi.advanceTimersByTimeAsync(60);
  expect(asked.filter(({ element }) => element === content(card))).toEqual([]);
  const frames = asked.filter(({ element }) => element.matches('.month-sheet')).pop()?.keyframes;
  if (!frames) return undefined;
  const at = (frame?: Keyframe) => parseFloat(String(frame?.transform).slice('translateY('.length));
  return at(frames[frames.length - 1]) < at(frames[0]) ? 'up' : 'down';
};

const UP: [number, number] = [6, -120];
const DOWN: [number, number] = [-6, 120];
const LEFT: [number, number] = [-120, 6];
/** Longer than a flick takes. */
const SLOW = Constants.TIMING.FLICK + 50;

describe('Full Month on a card that scrolls on its own', () => {
  it('takes no panning on its weeks, and turns on a finger up or down', async () => {
    const card = await mount();
    expect(haCard(card).classList).toContain('swipe-down');
    await swipe(card, weeks(card), UP);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    expect(await slides(card)).toBe('up');
    // Over by the clock, where the browser says nothing of it.
    await vi.advanceTimersByTimeAsync(600);
    await swipe(card, weeks(card), DOWN);
    await swipe(card, weeks(card), DOWN);
    expect(card._pages.pageRequested).toBe('2026-10-01');
    expect(await slides(card)).toBe('down');
  });

  it('hears the next finger once the last one lifted, though what it was on went with the month', async () => {
    const card = await mount();
    const on = (target: Element, type: string, pointerId: number, x: number, isPrimary = true) =>
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true }), {
          pointerId,
          pointerType: 'touch',
          button: 0,
          isPrimary,
          clientX: x,
          clientY: 300,
        }),
      );
    const stroke = async (
      pointerId: number,
      from: number,
      to: number,
      ends?: Element,
      isPrimary = true,
    ) => {
      const day = find(card, '.month-day');
      on(day, 'pointerdown', pointerId, from, isPrimary);
      on(weeks(card), 'pointermove', pointerId, to);
      await settle(card);
      if (!ends) return day;
      await vi.advanceTimersByTimeAsync(600);
      on(ends, 'pointerup', pointerId, to);
      return day;
    };
    const day = await stroke(1, 400, 330);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    day.remove();
    // A second finger while the first is down is none of a gesture's own.
    await stroke(2, 300, 400, undefined, false);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    on(day, 'pointerup', 1, 330);
    await vi.advanceTimersByTimeAsync(600);
    await stroke(3, 300, 400, document.body);
    expect(card._pages.pageRequested).toBeNull();
    // Nor where the browser tells the page alone.
    await stroke(4, 400, 300, weeks(card));
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('hears the next finger where the last one’s end was not heard, its day gone with the month', async () => {
    const card = await mount();
    pointer(weeks(card), 'pointerdown', 400, 300);
    pointer(weeks(card), 'pointermove', 330, 300);
    await settle(card);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    await vi.advanceTimersByTimeAsync(600);
    await swipe(card, weeks(card), [120, -6]);
    expect(card._pages.pageRequested).toBeNull();
  });

  it('loads the next month once a stroke goes its way, and for none that scrolls the page', async () => {
    // Months no other test has loaded.
    vi.setSystemTime(new Date('2028-03-15T10:00:00Z'));
    const card = await mount({ card_height: 'auto' });
    const asked = vi.spyOn(card.hass, 'callApi');
    const stroke = (dx: number, dy: number) => {
      pointer(weeks(card), 'pointerdown', 400, 300);
      for (const step of [0.25, 0.5, 1]) {
        pointer(weeks(card), 'pointermove', 400 + dx * step, 300 + dy * step);
      }
    };
    stroke(6, -80);
    pointer(weeks(card), 'pointercancel', 406, 220);
    await settle(card);
    expect(asked).not.toHaveBeenCalled();
    // Not far enough to turn yet.
    stroke(-30, 4);
    await settle(card);
    expect(card._pages.pageRequested).toBeNull();
    expect(asked).toHaveBeenCalled();
  });

  it('slides the month up or down for a finger sideways too', async () => {
    const card = await mount();
    await swipe(card, weeks(card), LEFT);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    expect(await slides(card)).toBe('up');
  });

  it('turns for a finger that begins on “+N more” as well, and opens nothing by it', async () => {
    const card = await mount();
    const more = document.createElement('button');
    more.className = 'month-more';
    find(card, '.month-day').append(more);
    await swipe(card, more, LEFT);
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('turns nothing for a slanted finger, or for one up or down over the heading', async () => {
    const card = await mount();
    await swipe(card, weeks(card), [80, -80]);
    expect(card._pages.pageRequested).toBeNull();
    await swipe(card, find(card, '.card-header-placeholder, .card-header'), UP);
    expect(card._pages.pageRequested).toBeNull();
  });

  it('moves nothing with a finger, and turns for a slow one as it lifts', async () => {
    const card = await mount();
    pointer(weeks(card), 'pointerdown', 400, 300);
    await vi.advanceTimersByTimeAsync(SLOW);
    pointer(weeks(card), 'pointermove', 402, 200);
    await settle(card);
    expect(content(card).style.transform).toBe('');
    expect(card._pages.pageRequested).toBeNull();
    pointer(weeks(card), 'pointerup', 402, 200);
    await settle(card);
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('turns for a flick before it lifts, and once in a touch however far it goes', async () => {
    const card = await mount();
    const at = weeks(card);
    pointer(at, 'pointerdown', 400, 300);
    pointer(at, 'pointermove', 360, 300);
    expect(card._pages.pageRequested).toBeNull();
    pointer(at, 'pointermove', 350, 300);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    await settle(card);
    pointer(at, 'pointermove', 200, 300);
    pointer(at, 'pointerup', 100, 300);
    await settle(card);
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('turns without sliding where motion is reduced', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const card = await mount();
    await swipe(card, weeks(card), UP);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    expect(await slides(card)).toBeUndefined();
  });

  it('turns up or down at full size and in a panel view, given no height', async () => {
    const full = await mount({ card_height: 'auto' });
    expect(haCard(full).classList).not.toContain('swipe-down');
    full.setPreviewFullSize(true);
    await settle(full);
    expect(haCard(full).classList).toContain('swipe-down');
    document.body.replaceChildren();
    const panel = await mount({ card_height: 'auto' }, 'panel');
    expect(haCard(panel).classList).toContain('swipe-down');
  });
});

describe('Full Month on a card that grows with the page', () => {
  it('leaves a finger up or down to the page, and turns sideways with the month sliding up', async () => {
    const card = await mount({ card_height: 'auto' });
    expect(haCard(card).classList).toContain('swipe-paging');
    expect(haCard(card).classList).not.toContain('swipe-down');
    await swipe(card, weeks(card), UP);
    expect(card._pages.pageRequested).toBeNull();
    await swipe(card, weeks(card), LEFT);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    expect(await slides(card)).toBe('up');
  });

  it('slides the month up or down for the arrows as well', async () => {
    const card = await mount({ card_height: 'auto' });
    card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
    await settle(card);
    expect(card._pages.pageRequested).toBe('2026-12-01');
    expect(await slides(card)).toBe('up');
  });
});

describe('what keeps a stroke from turning the month up or down', () => {
  it('leaves a finger up or down to weeks that run past a low card, to scroll them into view', async () => {
    const area = (element: Element, px: number) =>
      element.classList.contains('content-container') ? px : 0;
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return area(this, 420);
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return area(this, 90);
    });
    const card = await mount({ card_height: '150px' });
    expect(haCard(card).classList).not.toContain('swipe-down');
    await swipe(card, weeks(card), UP);
    expect(card._pages.pageRequested).toBeNull();
    await swipe(card, weeks(card), LEFT);
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  describe('floors a font or a theme raises on a low card', () => {
    /**
     * A card whose events area is `room` high, with the month's probes `probe` high: the weeks run
     * past the area once the floors written on the month (`--calendar-card-month-min`) do.
     */
    const lowCard = async (room: number) => {
      let probe = 5;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const height = this.classList.contains('month-probe') ? probe : 0;
        const width = this.classList.contains('month-container') ? 800 : 0;
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: height,
          width,
          height,
        } as DOMRect;
      });
      const isArea = (element: Element) => element.classList.contains('content-container');
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        const month = this.querySelector<HTMLElement>('.month-container');
        return isArea(this) && month
          ? Number.parseFloat(month.style.getPropertyValue('--calendar-card-month-min')) || 0
          : 0;
      });
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return isArea(this) ? room : 0;
      });
      const card = await mount({ card_height: '150px' });
      const raise = async (to: number) => {
        probe = to;
        // Only the probes' own watch hears it, as when a font loads: the card's box stays as it was.
        for (const observer of RecordingResizeObserver.instances) {
          if (observer.targets.some((target) => target.classList.contains('month-probe'))) {
            observer.callback([]);
          }
        }
        await settle(card);
      };
      return { card, raise };
    };

    it('leaves a finger up or down to the weeks they push past the card', async () => {
      const { card, raise } = await lowCard(90);
      expect(haCard(card).classList).toContain('swipe-down');
      await raise(20);
      expect(haCard(card).classList).not.toContain('swipe-down');
      await swipe(card, weeks(card), UP);
      expect(card._pages.pageRequested).toBeNull();
    });

    it('still turns up or down where the raised weeks fit', async () => {
      const { card, raise } = await lowCard(500);
      expect(haCard(card).classList).toContain('swipe-down');
      await raise(20);
      expect(haCard(card).classList).toContain('swipe-down');
      await swipe(card, weeks(card), UP);
      expect(card._pages.pageRequested).toBe('2026-12-01');
    });
  });

  it('turns nothing for a stroke that began on Full Month and ends on the Day List', async () => {
    const card = await mount();
    const at = weeks(card);
    pointer(at, 'pointerdown', 400, 300);
    await vi.advanceTimersByTimeAsync(SLOW);
    pointer(at, 'pointermove', 402, 240);
    for (const observer of RecordingResizeObserver.instances) {
      observer.callback([{ contentRect: { width: 320 } }]);
    }
    await settle(card);
    expect(card._month.drawnMode).toBe('day_list');
    pointer(haCard(card), 'pointermove', 403, 200);
    pointer(haCard(card), 'pointerup', 404, 180);
    await settle(card);
    expect(card._pages.pageRequested).toBeNull();
  });

  it('keeps a bent stroke to the axis it took first', async () => {
    const card = await mount();
    const at = weeks(card);
    pointer(at, 'pointerdown', 400, 300);
    await vi.advanceTimersByTimeAsync(SLOW);
    for (const [x, y] of [
      [385, 300],
      [345, 302],
      [345, 240],
      [345, 180],
    ]) {
      pointer(at, 'pointermove', x, y);
    }
    pointer(at, 'pointerup', 345, 180);
    await settle(card);
    expect(card._pages.pageRequested).toBeNull();
  });
});

describe('Full Month on a phone on its side', () => {
  const landscape = () => {
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('innerHeight', 390);
    vi.stubGlobal('outerWidth', 844);
    vi.stubGlobal('outerHeight', 390);
    vi.stubGlobal('screen', { width: 844, height: 390 });
    expect(isPhone()).toBe(true);
  };

  it('turns up or down with a height of its own', async () => {
    landscape();
    const card = await mount({ card_height: '600px' });
    expect(haCard(card).classList).toContain('swipe-down');
    await swipe(card, weeks(card), UP);
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('turns up or down in a Sections slot with rows of its own, and leaves it to the page without', async () => {
    landscape();
    const rows = await mount({ card_height: undefined, grid_options: { rows: 8 } }, 'grid');
    expect(haCard(rows).classList).toContain('swipe-down');
    document.body.replaceChildren();
    const own = await mount({ card_height: undefined }, 'grid');
    expect(haCard(own).classList).not.toContain('swipe-down');
  });
});

describe('A small month with one day’s list under its weeks', () => {
  it('draws as many rows of a day turned to during a slide as it has room for, at once', async () => {
    // Rows of 30 px and a button of 20 in a room of 100: two of five and "+3 more".
    const box = vi
      .mocked(HTMLElement.prototype.getBoundingClientRect)
      .getMockImplementation() as () => DOMRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = (top: number, height: number) => new DOMRect(0, top, 300, height);
      if (this.matches('.month-day-list, .month-day-list-rows')) return at(0, 100);
      const rows = [...(this.closest('.month-day-list-probe')?.querySelectorAll('td.event') ?? [])];
      if (this.matches('.month-day-table')) return at(0, 30 * rows.length);
      if (this.matches('td.event')) return at(30 * rows.indexOf(this), 30);
      return this.matches('.month-day-list-more') ? at(30 * rows.length, 20) : box.call(this);
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      config_version: 8,
      view: 'month',
      first_day_of_week: 'monday',
      card_height: '600px',
      toolbar: { show: true, navigation: true },
      month: { scroll: false },
      profiles: [{ id: 'ben', name: 'Ben', calendars: ['calendar.ben'] }],
    });
    const at = (day: string, hour: number) => `${day}T${10 + hour}:00:00Z`;
    card.hass = {
      ...hass(),
      states: { 'calendar.ben': { entity_id: 'calendar.ben', state: 'off', attributes: {} } },
      callApi: async () => {
        return ['2026-11-18', '2026-12-01', '2027-01-01'].flatMap((day) =>
          [0, 1, 2, 3, 4].map((hour) => ({
            summary: `Event ${hour}`,
            start: { dateTime: at(day, hour) },
            end: { dateTime: at(day, hour + 1) },
          })),
        );
      },
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    await card.updateEvents(true);
    await settle(card);
    for (const observer of RecordingResizeObserver.instances) {
      observer.callback([{ contentRect: { width: 350 } }]);
    }
    await settle(card);
    const listed = () =>
      [...card.shadowRoot!.querySelectorAll('.month-day-list td.event')].filter(
        (row) => !row.closest('.month-gone, .month-day-list-probe'),
      ).length;
    expect(listed()).toBe(2);
    await swipe(card, weeks(card), LEFT);
    await vi.advanceTimersByTimeAsync(100);
    await swipe(card, weeks(card), LEFT);
    expect(card._pages.pageShown).toBe('2027-01-01');
    expect(find(card, '.month-gone')).not.toBeNull();
    expect(listed()).toBe(2);
  });
});
