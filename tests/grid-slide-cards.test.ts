/**
 * The cards whose days slide sideways and those that keep their pages (backlog item 1051), what the keyboard
 * and a screen reader have of it, and the layouts picked over them (`grid-slide.test.ts` has the rest).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  DONE,
  EACH_DAY,
  type Mounted,
  days,
  drag,
  drawn,
  heldBack,
  name,
  on,
  seen,
  slid,
  slidCards,
  touch,
} from './helpers/slid-card';
import { DOWN, wholeDayCard } from './helpers/whole-day-card';
import { dayAddOn, findDayHit } from '../src/rendering/activation';
import { cardStyles } from '../src/rendering/styles';
import { seenIn } from '../src/rendering/veil';
import { getLocalDateKey as localKey } from '../src/utils/dates';
import { blockSpanPct } from '../src/utils/grid';

vi.hoisted(() => {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

slidCards();

describe('Left and Right on the dates', () => {
  const keyboard = async () => {
    const card = await slid();
    const root = card.card.shadowRoot;
    const dates = () =>
      seenIn(root, '.grid-head [role="button"]').filter((each) => dayAddOn(each) !== undefined);
    const press = (key: string) =>
      root.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
      );
    const focused = () => new Date(dayAddOn(root.activeElement)!).getDate();
    dates()[2].focus();
    return { card, root, dates, press, focused };
  };

  it('goes on past the last date in view, to the one after it', async () => {
    const { card, root, dates, press, focused } = await keyboard();
    press('ArrowRight');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
    expect(focused()).toBe(on(3).getDate());
    // Each press counts, those while the days move too.
    for (let presses = 0; presses < 5; presses += 1) press('ArrowRight');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(6));
    expect(focused()).toBe(on(8).getDate());
    // Within what is in view only the focus moves.
    press('ArrowLeft');
    press('ArrowLeft');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(6));
    expect(focused()).toBe(on(6).getDate());
    press('ArrowLeft');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(5));
    expect(focused()).toBe(on(5).getDate());
    expect(dates().filter(({ tabIndex }) => tabIndex === 0)).toEqual([root.activeElement]);
    // One back while they still move on is one less.
    for (let presses = 0; presses < 5; presses += 1) press('ArrowRight');
    press('ArrowLeft');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(8));
    expect(focused()).toBe(on(9).getDate());
  });

  it('goes on past every date drawn while held down, and from there with the next press', async () => {
    const { card, root, press, focused } = await keyboard();
    const first = root.activeElement;
    const held = new Set<Element>();
    for (let presses = 0; presses < 20; presses += 1) {
      press('ArrowRight');
      await card.settle(33);
      held.add(root.activeElement);
      expect(root.activeElement.closest('[aria-hidden]')).toBeNull();
    }
    expect(first.isConnected).toBe(false);
    // Once that date is gone the days have the focus, on which Enter opens none of them.
    expect([...held]).toEqual([first, card.area()]);
    const runs = vi.spyOn(card.card, '_activate').mockImplementation(() => {});
    press('Enter');
    expect(runs).not.toHaveBeenCalled();
    expect(card.card._day.dayIsOpen).toBe(false);
    await card.settle(DONE);
    expect(focused()).toBe(on(22).getDate());
    expect(seen(card)).toEqual(days(20));
    press('ArrowRight');
    await card.settle(DONE);
    expect(focused()).toBe(on(23).getDate());
    // On a date it does what a press there would.
    press('Enter');
    expect(runs).toHaveBeenCalledTimes(1);
  });
});

describe('the dates', () => {
  it.each([
    ['are said as ‹ or › brings them', true],
    ['are left unsaid under a finger', false],
  ])('%s', async (_name, isAsked) => {
    const card = await slid();
    const range = () => card.card.shadowRoot.querySelector('.toolbar-range-text');
    const had = range().textContent;
    let last = had;
    const heard: string[] = [];
    const { updated } = card.card;
    card.card.updated = function (...args: unknown[]) {
      updated.apply(this, args);
      const { textContent } = range();
      const region = range().closest('[aria-live]');
      if (textContent !== last && region.getAttribute('aria-live') !== 'off')
        heard.push(textContent);
      last = textContent;
    };
    if (isAsked) card.card._pages.turnPage(1);
    else await drag(card, 300);
    await card.settle(500);
    expect(range().textContent).not.toBe(had);
    expect(heard.length > 0).toBe(isAsked);
  });
});

describe('another layout, picked over days that slide', () => {
  // An event of a later day stands over all others in view.
  const early = { summary: 'Early', start: on(2, 7, 30), end: on(2, 8) };
  const late = { summary: 'Late', start: on(4, 7, 15), end: on(4, 8) };
  const click = (card: Mounted, selector: string) =>
    card.card.shadowRoot.querySelector(selector).click();
  const press = async (card: Mounted, selector: string) => {
    click(card, selector);
    await card.settle(DONE);
  };
  const LAYOUTS = {
    Day: (card: Mounted) => {
      click(card, '.mode-button[aria-haspopup]');
      return press(card, '[data-mode="day"]');
    },
    Agenda: (card: Mounted) => press(card, '.layout-menu-row[data-view="agenda"]'),
    Month: (card: Mounted) => press(card, '.layout-menu-row[data-view="month"]'),
  };
  type Layout = keyof typeof LAYOUTS;
  const slides = async () => {
    const card = await slid({ toolbar: { show: true, view_switcher: true } }, [
      ...EACH_DAY,
      early,
      late,
    ]);
    expect(card.card._gridRun.slides).toBe(true);
    // Each event where it is drawn, which is what is read.
    const boxes = vi.mocked(Element.prototype.getBoundingClientRect);
    const boxOf = boxes.getMockImplementation()!;
    boxes.mockImplementation(function (this: Element) {
      const day = this.matches('.grid-event') && this.closest('.grid-day-body');
      if (!day) return boxOf.call(this);
      const { left, top, width, height } = boxOf.call(day);
      const span = blockSpanPct(this as HTMLElement);
      return new DOMRect(
        left,
        top + (span.top / 100) * height,
        width,
        (span.height / 100) * height,
      );
    });
    return card;
  };

  it.each(Object.keys(LAYOUTS) as Layout[])(
    'opens %s where the card does, while nobody has touched them',
    async (layout) => {
      const card = await slides();
      await LAYOUTS[layout](card);
      const { _pages: pages, _month: month, effectiveView } = card.card;
      expect(effectiveView).toBe({ Day: 'grid', Agenda: 'list', Month: 'month' }[layout]);
      expect(pages.pageRequested).toBeNull();
      expect(month.headingSelection).toBeNull();
      expect(month.monthSelection).toBeNull();
    },
  );

  it.each([
    ['Day', 0],
    ['Day', 300],
    ['Agenda', 0],
    ['Agenda', 300],
  ] as const)('starts %s at its own start, slid by %s, and leads back', async (layout, by) => {
    const card = await slides();
    if (by > 0) await drag(card, by);
    await LAYOUTS[layout](card);
    if (layout === 'Day') {
      const day = card.block(name(by / 100))!.closest('.grid-day-body')!;
      expect(day.hasAttribute('aria-hidden')).toBe(false);
      expect(Math.abs(day.getBoundingClientRect().left - 50)).toBeLessThanOrEqual(1);
    } else expect(card.area().scrollLeft).toBe(0);
    click(card, layout === 'Day' ? '.mode-button[aria-haspopup]' : '.view-switcher-pill');
    await press(card, layout === 'Day' ? '[data-mode="days"]' : '[data-view="time_grid"][role]');
    expect(card.card._gridRun.slides).toBe(true);
    expect(card.area().scrollLeft).toBeGreaterThan(0);
    expect(seen(card)).toEqual(by > 0 ? [name(3), 'Late', name(5)] : [name(0), name(1), 'Early']);
  });

  it.each(Object.keys(LAYOUTS) as Layout[])('opens %s on the day they rest on', async (layout) => {
    const card = await slides();
    // The later day's event is in view, and not on the first day.
    await drag(card, 300);
    expect(seen(card)[0]).toBe(name(3));
    await LAYOUTS[layout](card);
    const { _pages: pages, _month: month } = card.card;
    expect(pages.pageRequested).toBe(layout === 'Month' ? null : localKey(on(3)));
    expect(month.headingSelection).toBeNull();
    expect(month.monthSelection?.day).toBe(layout === 'Month' ? localKey(on(3)) : undefined);
  });

  describe.each([
    ['› takes them on', 3, (card: Mounted) => card.card._pages.turnPage(1)],
    ['‹ takes them back', -3, (card: Mounted) => card.card._pages.turnPage(-1)],
    [
      // A fast one, which turns a page (backlog item 1061).
      'a finger has flung them',
      3,
      async (card: Mounted) => {
        touch(card.area(), 'touchstart');
        card.area().scrollLeft += 80;
        await card.settle(40);
        touch(card.area(), 'touchend');
        await card.settle(60);
      },
    ],
    [
      'the events of the day they rest on are awaited',
      40,
      async (card: Mounted) => {
        heldBack(card);
        for (let slides = 0; slides < 4; slides += 1) await drag(card, 1000);
      },
    ],
  ])('while %s', (_name, day, go) => {
    it.each(Object.keys(LAYOUTS) as Layout[])('opens %s on the day they go to', async (layout) => {
      const card = await slides();
      await go(card);
      await card.settle(100);
      const { _pages: pages, _month: month } = card.card;
      expect(pages.pageRequested).not.toBe(localKey(on(day)));
      await LAYOUTS[layout](card);
      if (layout === 'Month') expect(month.monthSelection?.day).toBe(localKey(on(day)));
      else expect(pages.pageRequested).toBe(localKey(on(day)));
    });
  });

  it('keeps the day they go to in view as they get room for more', async () => {
    const card = await slides();
    card.card._pages.turnPage(1);
    await card.settle(100);
    const { _gridRun: run } = card.card;
    run._recount(run._count);
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(card.card._pages.pageRequested).toBe(localKey(on(3)));
  });

  it.each([
    [40, 1],
    [-40, -1],
    [15, 0],
    [-160, -2],
  ])('goes by where a finger that took them %s px would leave them', async (by, day) => {
    const page = day === 0 ? null : localKey(on(day));
    const lifted = await slides();
    await drag(lifted, by);
    expect(lifted.card._pages.pageRequested).toBe(page);
    lifted.card.remove();
    const picked = await slides();
    await drag(picked, by, false);
    await LAYOUTS.Day(picked);
    expect(picked.card._pages.pageRequested).toBe(page);
  });

  it('goes by where a finger has them, though the browser put the area at its start since', async () => {
    const card = await slides();
    await drag(card, 100, false);
    // Nothing has told the card of it yet.
    card.area().scrollLeft = 0;
    await LAYOUTS.Day(card);
    expect(card.card._pages.pageRequested).toBe(localKey(on(1)));
  });

  it('goes by where they rest, though something else scrolled them just now', async () => {
    const card = await slides();
    card.area().scrollLeft += 200;
    expect(card.card._gridRun.dayAhead).toBeNull();
    await LAYOUTS.Day(card);
    expect(card.card._pages.pageRequested).toBeNull();
  });

  it.each([
    ['goes on past what a search found as the days move on', true, 3],
    ['goes to what a search found while they stand', false, 1],
  ])('%s', async (_name, moves, day) => {
    const card = await slides();
    vi.spyOn(card.card._reading._host, 'ringedDay').mockReturnValue(localKey(on(1)));
    if (moves) card.card._pages.turnPage(1);
    await card.settle(100);
    await LAYOUTS.Day(card);
    expect(card.card._pages.pageRequested).toBe(localKey(on(day)));
  });

  it('comes back to several days where they were going', async () => {
    const card = await slides();
    card.card._pages.turnPage(1);
    await card.settle(100);
    await LAYOUTS.Agenda(card);
    await press(card, '.view-switcher-pill');
    await press(card, '[data-view="time_grid"][role]');
    expect(card.card._pages.pageRequested).toBe(localKey(on(3)));
    expect(card.card._gridRun.slides).toBe(true);
  });
});

describe('the way between several days that slid and one', () => {
  /** What moves, and from where to where. */
  interface Way {
    readonly on: HTMLElement;
    readonly from: Keyframe;
    readonly to: Keyframe;
  }
  let played: Way[] = [];

  beforeEach(() => {
    played = [];
    const animate = function (this: HTMLElement, way: Keyframe[]) {
      played.push({ on: this, from: way[0], to: way[way.length - 1] });
      return { finished: Promise.resolve(), cancel: () => {}, playState: 'running' };
    };
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  });

  afterEach(() => void Reflect.deleteProperty(Element.prototype, 'animate'));

  /** The dates that come by themselves, by their numbers, and from how far across. */
  const came = () => {
    // Made anew by another draw before a frame, as the last of them has it.
    const each = new Map<number, number>();
    for (const { on: date, from } of played) {
      const [, by] = /^translate\((\S+)px, /.exec(String(from.transform)) ?? [];
      const day = Number(date.textContent);
      if (by && day) each.set(day, Number(by));
    }
    return [...each];
  };
  /** That they come from so far across, less the little what left had gone by the draw. */
  const cameFrom = (expected: ReadonlyArray<readonly [day: number, by: number]>) => {
    const now = came();
    expect(now.map(([day]) => day)).toEqual(expected.map(([day]) => day));
    now.forEach(([, by], at) => {
      expect(by / expected[at][1]).toBeGreaterThan(0.79);
      expect(by / expected[at][1]).toBeLessThanOrEqual(1.01);
    });
  };

  it('takes the dates in view along, there and back, after a slide in each', async () => {
    const card = await slid({ toolbar: { show: true } });
    const root = card.card.shadowRoot;
    root.querySelector('ha-card').style.backgroundColor = 'rgb(255, 255, 255)';
    const boxes = vi.mocked(Element.prototype.getBoundingClientRect);
    const boxOf = boxes.getMockImplementation()!;
    boxes.mockImplementation(function (this: Element) {
      if (this.matches('.grid-day-header .day')) {
        return new DOMRect(
          this.closest('.grid-day-header')!.getBoundingClientRect().left,
          20,
          20,
          20,
        );
      }
      const at = this.matches('.week-day > .day')
        ? [...root.querySelectorAll('.week-day > .day')].indexOf(this)
        : -1;
      return at >= 0 ? new DOMRect(50 + 40 * at, 5, 20, 20) : boxOf.call(this);
    });
    for (const [side, px] of [
      ['offsetWidth', 320],
      ['offsetHeight', 700],
    ] as const) {
      const sizes = vi.mocked(Object.getOwnPropertyDescriptor(HTMLElement.prototype, side)!.get!);
      const sizeOf = sizes.getMockImplementation()!;
      sizes.mockImplementation(function (this: HTMLElement) {
        return this.localName === 'ha-card' ? px : sizeOf.call(this);
      });
    }
    const pick = async (mode: string) => {
      played = [];
      root.querySelector(`.layout-menu-row[data-mode="${mode}"]`).click();
      await card.settle(DONE);
    };
    // Thursday to Saturday, the last three of the week over a day.
    await drag(card, 200);
    expect(seen(card)).toEqual(days(2));
    await pick('day');
    cameFrom([
      [18, -160],
      [19, -100],
      [20, -40],
    ]);
    // To Friday and back to three days, of which Friday and Saturday were in that week.
    await drag(card, 300);
    await pick('days');
    expect(seen(card)).toEqual(days(3));
    cameFrom([
      [19, 200],
      [20, 140],
    ]);
  });
});

describe('the days stay a page', () => {
  it.each([
    ['where the hours don’t scroll', { scroll: 'off' }],
    ['without a way to turn it', { toolbar: { show: false }, swipe_navigation: false }],
  ])('%s', async (_name, config) => {
    const card = await slid(config);
    expect(card.card.shadowRoot.querySelector('.grid-container')).not.toBeNull();
    expect(card.card.shadowRoot.querySelector('.grid-container.slides')).toBeNull();
    // ‹ and › turn a page of them all the same.
    const count = drawn(card);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(card.card._pages.pageShown).toBe(localKey(on(count)));
    expect(drawn(card)).toBe(count);
  });
});

describe('a day opened over them', () => {
  it('turns by itself, and leads back to days that slide', async () => {
    const card = await slid();
    card.card._day.openDay(on(1));
    await card.settle(DONE);
    expect(card.card._day.dayIsOpen).toBe(true);
    expect(card.card._gridRun.slides).toBe(false);
    card.card._day.closeDay();
    await card.settle(DONE);
    expect(card.card._gridRun.slides).toBe(true);
    expect(seen(card)).toEqual(days(0));
  });
});

it('keeps the hour axis under the bar a page scrolls beneath, however high it stands in the grid', () => {
  const layers = declarations(cardStyles.cssText).filter(
    ({ property, selectors }) =>
      property === 'isolation' && selectors.includes('.grid-container.slides'),
  );
  expect(layers.map(({ value }) => value)).toEqual(['isolate']);
});

describe('the days slide as well', () => {
  /** What the elements beside the days in view say, after them. */
  const seenAfter = (root: ShadowRoot, selector: string): string[] => {
    const all = [...root.querySelectorAll(selector)];
    const last = all.map((each) => each.closest('[aria-hidden]') === null).lastIndexOf(true);
    return all.slice(last + 1).map((each) => each.textContent!.trim());
  };

  /** Slides on by a day, turns a page and goes home, wherever the days start. */
  const goesAround = async (card: Mounted, first = 0, count = 3) => {
    expect(card.card._gridRun.slides).toBe(true);
    expect(seen(card)).toEqual(days(first, count));
    await drag(card, 300 / count);
    expect(seen(card)).toEqual(days(first + 1, count));
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(first + 1 + count, count));
    card.card._pages.turnHome();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(first, count));
  };

  it('with lanes, whose events each day keeps in theirs', async () => {
    const widths = () =>
      new Set(
        [...card.card.shadowRoot.querySelectorAll('.grid-event')].map(
          (each: HTMLElement) => /width: ?calc\((\d+)%/.exec(each.getAttribute('style')!)?.[1],
        ),
      );
    const lanes = {
      mode: 'days',
      lanes: true,
      days: { min_days_to_show: 3, min_day_width: '20px' },
    };
    const card = await slid(
      {
        toolbar: { show: true, legend: 'chips' },
        time_grid: lanes,
        profiles: [
          { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
          { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
        ],
      },
      EACH_DAY.map((event) => ({ ...event, calendar: 'calendar.ben' })),
    );
    expect(card.card._lanes.lanesDrawn).toHaveLength(2);
    await goesAround(card);
    expect(widths()).toEqual(new Set(['50']));
    // Every day drawn has as many as there are now, those too that held nothing of the one that left.
    card.card.shadowRoot.querySelector('.legend-chip').click();
    await card.settle(DONE);
    expect(widths()).toEqual(new Set(['100']));
  });

  it('with a lane whose calendar failed, which the first day in view says and no other', async () => {
    const card = await slid({
      time_grid: {
        mode: 'days',
        lanes: true,
        days: { min_days_to_show: 3, min_day_width: '20px' },
      },
      profiles: [
        { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
        { id: 'ben', name: 'Ben', calendars: [DOWN] },
      ],
    });
    const said = () =>
      [...card.card.shadowRoot.querySelectorAll('.grid-lane-says')].map((each: Element) =>
        each.closest('.grid-day-body')!.querySelector('.event-title')?.textContent?.trim(),
      );
    expect(card.card._gridRun.slides).toBe(true);
    expect(card.card.shadowRoot.querySelectorAll('.grid-lane-untold')).toHaveLength(drawn(card));
    expect(said()).toEqual([name(0)]);
    await drag(card, 100);
    expect(said()).toEqual([name(1)]);
  });

  it('from right to left, where the next days come in at the left', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    card.card.style.direction = 'rtl';
    await card.settle(DONE);
    expect(card.area().scrollLeft).toBeLessThan(0);
    const { _gridRun: run } = card.card;
    // In the order they are read, from the right.
    const inOrder = () => seen(card, 10).reverse();
    expect(inOrder()).toEqual(days(0));
    await drag(card, -100);
    expect(inOrder()).toEqual(days(1));
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(inOrder()).toEqual(days(4));
    // Another direction is the same day at the other end of the area.
    card.card.style.direction = '';
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(run.slides).toBe(true);
    expect(card.area().scrollLeft).toBeGreaterThan(0);
    expect(seen(card)).toEqual(days(4));
  });

  it('in full size, which starts with the day they rest on', async () => {
    const card = await slid();
    await drag(card, 100);
    const shows = vi.spyOn(card.card, '_showDialog').mockImplementation(() => {});
    card.card._openOverlay();
    const [[, params]] = shows.mock.calls as [[string, { first?: Date }]];
    expect(localKey(params.first!)).toBe(localKey(on(1)));
    const other = document.createElement('calendar-card-pro-dev') as Mounted['card'];
    other.hass = card.card.hass;
    other.setConfig({
      config_version: 8,
      view: 'time_grid',
      toolbar: { show: true },
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      days_to_show: 5,
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
      time_grid: { mode: 'days' },
    });
    // A Wednesday in the middle of a working week.
    other.openOn(on(1), undefined, false, null, on(1));
    expect(other._pages.pageRequested).toBe(localKey(on(1)));
  });

  it('in full size', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    card.card.overlayFrame = { close: () => undefined };
    await card.settle(DONE);
    await goesAround(card);
  });

  it('on a phone, where the page scrolls the hours', async () => {
    vi.stubGlobal('innerWidth', 390);
    const card = await slid();
    expect(card.card.effectiveConfig._gridWholeDay).toBeUndefined();
    await goesAround(card);
    vi.unstubAllGlobals();
  });

  it('by a page for a swipe over the heading, which lies outside them', async () => {
    const card = await slid();
    const swipe = async (from: Element, by: number) => {
      const finger = (type: string, clientX: number) =>
        from.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
            pointerId: 7,
            button: 0,
            isPrimary: true,
            pointerType: 'touch',
            clientX,
            clientY: 20,
          }),
        );
      finger('pointerdown', 200);
      for (let step = 1; step <= 5; step += 1) finger('pointermove', 200 + (by * step) / 5);
      finger('pointerup', 200 + by);
      await card.settle(DONE);
    };
    const heading = card.card.shadowRoot.querySelector('.header-container')!;
    await swipe(heading, -120);
    expect(seen(card)).toEqual(days(3));
    await swipe(heading, 120);
    expect(seen(card)).toEqual(days(0));
    // Over the days the browser scrolls them, and the card turns nothing beside that.
    await swipe(card.area().querySelector('.grid-day-header')!, -120);
    expect(seen(card)).toEqual(days(0));
  });

  it('a single one at a time, with its date, and no week or weather under it (backlog item 1057)', async () => {
    const card = await slid({
      time_grid: { mode: 'day', days: { min_days_to_show: 1 } },
      show_week_numbers: 'iso',
    });
    const root = card.card.shadowRoot;
    const stands = (day: number) => {
      expect(card.card._gridRun.slides).toBe(true);
      expect(localKey(card.card._weekDrawn)).toBe(localKey(on(day)));
      expect(card.block(name(day))?.closest('[aria-hidden]')).toBeNull();
      const marked = root.querySelector('.week-row [aria-pressed="true"] .day');
      expect(marked?.textContent?.trim()).toBe(String(on(day).getDate()));
      // The week row above says the date, so no day under it draws a row of its own.
      return root.querySelectorAll('.grid-day-undated .week-number, .grid-day-undated .weather')
        .length;
    };
    expect(stands(0)).toBe(0);
    const plays = vi.spyOn(card.card._swipe, '_play');
    // The day after next is there too, so a finger goes on to the next without a draw.
    const draws = vi.spyOn(card.card._gridRun, 'draw');
    await drag(card, 290, false);
    expect(draws).not.toHaveBeenCalled();
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(stands(1)).toBe(0);
    expect(plays).not.toHaveBeenCalled();
    // Thursday to Monday, and the week over it with it.
    card.card._pages.turnPage(1);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(stands(3)).toBe(0);
    // Nor does the day beside it, drawn ahead for a finger.
    await drag(card, 300);
    expect(seenAfter(root, '.grid-day-undated .week-number')).toEqual([]);
    expect(stands(4)).toBe(0);
    // However far a finger takes a single day, it goes on by one (backlog item 1061).
    await drag(card, 600);
    expect(stands(5)).toBe(0);
    expect(plays.mock.calls.map(([parts]) => parts)).toEqual([[root.querySelector('.week-row')]]);
  });

  it.each([
    ['stay where they are under a finger', true],
    ['are those of the day ‹ and › lead to', false],
  ])('the hours of a day taller than the card %s', async (_name, isByHand) => {
    const noon = { summary: 'Noon', start: on(1, 14), end: on(1, 15) };
    const card = await wholeDayCard(
      [{ summary: 'Early', start: on(0, 13), end: on(0, 14) }, noon],
      { days_to_show: 1, card_height: '400px', time_grid: { mode: 'day', hour_height: '60px' } },
      true,
      300,
    );
    await card.settle(DONE);
    const opened = card.top();
    if (isByHand) await drag(card, 300);
    else card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(seen(card)).toEqual(['Noon']);
    expect(card.top() === opened).toBe(isByHand);
  });

  it('one over lanes, each with its own all-day items under their names', async () => {
    const trips = [0, 2].map((day) => ({
      summary: `Trip ${day}`,
      start: on(day),
      end: on(day + 2),
    }));
    const card = await slid(
      {
        time_grid: { mode: 'day', lanes: true, min_day_width: '20px' },
        profiles: [
          { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
          { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
        ],
      },
      [...EACH_DAY, ...trips],
    );
    const inView = (selector: string) =>
      [...card.card.shadowRoot.querySelectorAll(selector)]
        .filter(
          (each: Element) =>
            !each.closest(
              '.slides > [aria-hidden], .grid-head > [aria-hidden], .grid-band-lanes[aria-hidden]',
            ),
        )
        .map((each: Element) => each.textContent?.trim().replace(/\s+/g, ' '));
    expect(card.card._gridRun.slides).toBe(true);
    expect(card.card.shadowRoot.querySelectorAll('.grid-band-lanes')).toHaveLength(5);
    // Both calendars hold the same.
    const stands = (day: number) => {
      expect(inView('.grid-event .event-title')).toEqual([name(day), name(day)]);
      expect(new Set(inView('.grid-band-lanes .grid-banner'))).toEqual(
        new Set([`Trip ${day - (day % 2)}`]),
      );
      expect(inView('.grid-lane-heads > *')).toHaveLength(2);
    };
    stands(0);
    await drag(card, 300);
    stands(1);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    stands(2);
    // A press in the band is on the day in view, in the lane under it.
    const band = card.card.shadowRoot.querySelector('.grid-allday-band');
    const boxes = [...band.querySelectorAll('.grid-band-lanes')] as HTMLElement[];
    boxes.forEach((box) => {
      const isIn = !box.hasAttribute('aria-hidden');
      box.getBoundingClientRect = () => new DOMRect(isIn ? 50 : 900, 100, 100, 20);
    });
    const hit = findDayHit([band], card.card, { x: 120, y: 110 });
    expect([new Date(hit!.timestamp).getDate(), hit!.lane]).toEqual([
      on(2).getDate(),
      card.card._lanes.lanesDrawn[1].key,
    ]);
  });

  it('one over lanes, whose band is the one things are looked for and put in', async () => {
    const each = [0, 1, 2, 3].flatMap((day) =>
      ['Bins', 'Holiday', 'Fair', 'Market'].map((what) => ({
        summary: `${what} ${day}`,
        start: on(day),
        end: on(day + 2),
      })),
    );
    const card = await slid(
      {
        time_grid: { mode: 'day', lanes: true, min_day_width: '20px' },
        profiles: [
          { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
          { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
        ],
      },
      [...EACH_DAY, ...each],
    );
    await drag(card, 300);
    const root = card.card.shadowRoot;
    const band = root.querySelector('.grid-band-lanes:not([aria-hidden])');
    // A found event that has no row there is behind the count of the day in view.
    expect(root.querySelectorAll('.grid-more').length).toBeGreaterThan(2);
    card.card._searchRingGridDay = { column: '1', day: on(1) };
    expect(band.contains(card.card._gridRingMore().button)).toBe(true);
    // A new event of two days is cut at the end of the one in view.
    card.card._edits.newShown = {
      title: 'Trip',
      times: { allDay: true, start: on(1), end: on(2) },
    };
    card.card._edits._paintNewBlocks();
    expect(band.querySelector('.grid-new-event .grid-banner').className).toContain(
      'continues-after',
    );
  });

  describe('on a card with a working week', () => {
    const week = async () =>
      slid({
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 5,
        time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
      });
    const turned = async (card: Mounted, direction: -1 | 1) => {
      card.card._pages.turnPage(direction);
      await card.settle(DONE);
      return seen(card);
    };

    it('on through the weekend, which › leaves out', async () => {
      const card = await week();
      const { _pages: pages } = card.card;
      expect(seen(card)).toEqual(days(-1, 5));
      // Wednesday to Sunday.
      await drag(card, 120);
      expect(seen(card)).toEqual(days(1, 5));
      expect(pages.pageRange(pages.pageShown).days).toBe(5);
      expect(await turned(card, 1)).toEqual(days(6, 5));
      expect(await turned(card, 1)).toEqual(days(13, 5));
    });

    it('and on a card too narrow for it, whose last page ends with the week', async () => {
      const card = await slid({
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 5,
        time_grid: { mode: 'days', days: { min_days_to_show: 2, min_days_fallback: 'cramp' } },
      });
      // Two days at a time, as a card that measures as narrow draws them.
      card.card._takeFit({ view: 'grid', columns: 2 });
      card.card._refitPage();
      await card.settle(DONE);
      await drag(card, 150);
      expect(card.card._gridRun.slides).toBe(true);
      expect(seen(card)).toEqual(days(2, 2));
      // Thursday and Friday, the next week, and Thursday again on the way back: never Friday alone.
      expect(await turned(card, 1)).toEqual(days(6, 2));
      expect(await turned(card, 1)).toEqual(days(8, 2));
      expect(await turned(card, 1)).toEqual(days(9, 2));
      expect(await turned(card, 1)).toEqual(days(13, 2));
      expect(await turned(card, -1)).toEqual(days(9, 2));
      expect(await turned(card, -1)).toEqual(days(8, 2));
    });

    it('and on its last page, cut again with the week as the card grows', async () => {
      const card = await slid({
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 5,
        time_grid: { mode: 'days', days: { min_days_to_show: 2, min_days_fallback: 'cramp' } },
      });
      card.card._takeFit({ view: 'grid', columns: 2 });
      card.card._refitPage();
      await card.settle(DONE);
      expect(await turned(card, 1)).toEqual(days(1, 2));
      expect(await turned(card, 1)).toEqual(days(2, 2));
      expect(card.card._gridRun.slides).toBe(true);
      // Three days now fit: Wednesday to Friday, never Thursday to Saturday.
      card.card._takeFit({ view: 'grid', columns: 3 });
      card.card._refitPage();
      await card.settle(DONE);
      expect(card.card._gridRun.slides).toBe(true);
      expect(seen(card)).toEqual(days(1, 3));
    });

    it('and leaves a weekend it rests on once it draws another number of days', async () => {
      const card = await slid({
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 5,
        time_grid: { mode: 'days', days: { min_days_to_show: 1, min_days_fallback: 'cramp' } },
      });
      const fit = async (columns: number) => {
        card.card._takeFit({ view: 'grid', columns });
        card.card._refitPage();
        await card.settle(DONE);
      };
      await fit(1);
      // One day, on Friday, and a finger on to Saturday, where it may rest.
      card.card._pages.goToPage(on(3));
      await card.settle(DONE);
      await drag(card, 300);
      expect([card.card._gridRun.slides, seen(card)]).toEqual([true, days(4, 1)]);
      await fit(1);
      expect(seen(card)).toEqual(days(4, 1));
      await fit(2);
      expect([card.card._gridRun.slides, seen(card)]).toEqual([true, days(2, 2)]);
    });

    it('and a single day from Friday to Monday, over columns that are all there', async () => {
      const card = await slid({
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 5,
        time_grid: { mode: 'day', days: { min_days_to_show: 1 } },
      });
      const strips = vi.spyOn(card.card._gridRun, 'draw');
      const { _track: track } = card.card._gridRun;
      for (const day of [1, 2, 3, 6, 7]) {
        const from = track.at;
        const turns = turned(card, 1);
        // The whole way there, a weekend too.
        expect(track.at).toBe(from);
        await turns;
        expect(seen(card)).toEqual(days(day, 1));
      }
      expect(await turned(card, -1)).toEqual(days(6, 1));
      expect(await turned(card, -1)).toEqual(days(3, 1));
      const drew = strips.mock.results.flatMap(({ value }) => (value ? [value] : []));
      expect(drew.length).toBeGreaterThan(0);
      for (const { strip, days: each } of drew) {
        expect(strip.from).toBeGreaterThanOrEqual(0);
        expect(strip.from + each.length).toBeLessThanOrEqual(strip.columns);
      }
    });

    it.each([
      ['a Wednesday', 120, 1],
      ['a Saturday', 300, 4],
    ])('and stays on %s as the width or the zone changes', async (_name, by, day) => {
      const card = await week();
      await drag(card, by);
      expect(seen(card)).toEqual(days(day, 5));
      card.card._refitPage();
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(day, 5));
      card.card._zoneMoved();
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(day, 5));
      expect(card.card._gridRun.slides).toBe(true);
    });

    it('and on the week of a day picked, which it keeps for a width that shows fewer', async () => {
      const card = await week();
      const { _pages: pages } = card.card;
      pages.goToPickedDate(localKey(on(8)));
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(6, 5));
      card.card._refitPage();
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(6, 5));
      expect(pages.carriedDay).toBe(localKey(on(8)));
    });

    it('and from a Saturday to the Monday before it or after', async () => {
      const card = await week();
      await drag(card, 300);
      expect(seen(card)).toEqual(days(4, 5));
      expect(await turned(card, -1)).toEqual(days(-1, 5));
      await drag(card, 300);
      expect(await turned(card, 1)).toEqual(days(6, 5));
    });
  });
});
