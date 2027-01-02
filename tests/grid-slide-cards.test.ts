/**
 * The cards whose days slide sideways and those that keep their pages (backlog item 1051), what the keyboard
 * and a screen reader have of it, and the layouts picked over them (`grid-slide.test.ts` has the rest).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { shiftOf } from './helpers/motions';
import {
  DONE,
  EACH_DAY,
  FRAME,
  Finger,
  type Mounted,
  ONE,
  days,
  drag,
  drawn,
  heldBack,
  name,
  on,
  seen,
  slid,
  slidCards,
} from './helpers/slid-card';
import { DOWN, type HourEvent, wholeDayCard } from './helpers/whole-day-card';
import { dayAddOn, findDayHit } from '../src/rendering/activation';
import { cardStyles } from '../src/rendering/styles';
import { seenIn } from '../src/rendering/veil';
import { getLocalDateKey as localKey } from '../src/utils/dates';
import { blockSpanPct } from '../src/utils/grid';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year';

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

// Before what never answers a request, which later ones for the same days would wait for.
describe('a day opened over them', () => {
  const opened = async (over: object = {}, events?: HourEvent[]) => {
    const card = await slid(over, events);
    card.card._day.openDay(on(1));
    await card.settle(DONE);
    expect(card.card._day.dayIsOpen).toBe(true);
    expect(seen(card)).toEqual(days(1, 1));
    return card;
  };
  const asked = (card: Mounted) => localKey(card.card._day.dayAsked);

  it.each([
    ['several days', {}],
    ['a single day', ONE],
    ['a month', { view: 'month' }],
  ])('over %s slides as those do, and leads back to them', async (_name, over) => {
    const card = await opened(over);
    const page = card.card._pages.pageRequested;
    expect(card.card._gridRun.slides).toBe(true);
    const plays = vi.spyOn(card.card._swipe, '_play');
    const finger = new Finger(card);
    await finger.goes(60, 5);
    // It follows, with the next one beside it.
    const body = card.block(name(1))!.closest<HTMLElement>('.grid-day-body')!;
    expect(shiftOf(body)).toBeLessThan(-40);
    expect(card.block(name(2))).toBeTruthy();
    finger.lifts();
    await card.settle(DONE);
    expect(asked(card)).toBe(localKey(on(2)));
    expect(card.card._day.dayPending).toBe(false);
    expect(seen(card)).toEqual(days(2, 1));
    // ‹ and › have it go the same way.
    const nav = card.card._day.dayNavigation({});
    nav.onNext();
    await card.settle(60);
    expect(shiftOf(card.block(name(3))!.closest<HTMLElement>('.grid-day-body')!)).not.toBe(0);
    await card.settle(DONE);
    expect(asked(card)).toBe(localKey(on(3)));
    nav.onPrevious();
    await card.settle(DONE);
    expect(asked(card)).toBe(localKey(on(2)));
    expect(plays).not.toHaveBeenCalled();
    // The page it lies over is as it was.
    expect(card.card._pages.pageRequested).toBe(page);
    card.card._day.leaveDay();
    await card.settle(DONE);
    expect(card.card._day.dayIsOpen).toBe(false);
    expect(card.card._gridRun.slides).toBe(card.card.effectiveView === 'grid');
  });

  it.each(['planner', 'month_columns'])(
    'slides over a year whose %s a finger scrolls sideways itself',
    async (mode) => {
      const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
      setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
      const year = { mode, modes: [mode] };
      const narrow = { view: 'year', mode };
      const card = await slid({ view: 'month', views: ['month', 'year'] });
      card.card.setConfig({ ...card.card.given.config, view: 'year', year, narrow });
      await card.settle(DONE);
      const swipes = () => [
        card.card._swipe.swipeAvailable,
        card.card._swipe.headSwipeAvailable,
        card.card._gridRun.slides,
        /\bswipe-/.test(card.card.shadowRoot!.querySelector('ha-card')!.className),
      ];
      const none = [false, false, false, false];
      // A card this narrow has the Planner only where its narrow start says so, which waits for a width.
      card.card._modes.decideStart(100);
      card.card.requestUpdate();
      await card.settle(DONE);
      expect(card.card._year.yearScrollsSideways).toBe(true);
      expect(swipes()).toEqual(none);
      card.card._day.openDay(on(1));
      await card.settle(DONE);
      expect(swipes()).toEqual([false, true, true, true]);
      await drag(card, 200);
      expect(asked(card)).toBe(localKey(on(2)));
      await drag(card, -200);
      expect(asked(card)).toBe(localKey(on(1)));
      // The year is the finger's own again.
      card.card._day.leaveDay();
      await card.settle(DONE);
      expect(card.card.effectiveView).toBe('year');
      expect(swipes()).toEqual(none);
      // A month opened out of it is swiped as well, whichever way it turns.
      card.card._visit.openMonth(on(0), false);
      await card.settle(DONE);
      expect(card.card.effectiveView).toBe('month');
      expect(card.card._swipe.swipeAvailable).toBe(true);
      card.card._visit.leaveMonth(false);
      await card.settle(DONE);
      expect(swipes()).toEqual(none);
    },
  );

  it('goes on past what the page under it holds, before its events are in', async () => {
    const card = await slid({ view: 'month' });
    // The page of June ends with July 12.
    card.card._day.openDay(on(25));
    await card.settle(DONE);
    const loads = heldBack(card);
    for (let day = 26; day < 29; day += 1) {
      card.card._day.dayNavigation({}).onNext();
      await card.settle(60);
    }
    await card.settle(DONE);
    expect(card.card._day.dayPending).toBe(true);
    expect(asked(card)).toBe(localKey(on(28)));
    expect(card.area().hasAttribute('inert')).toBe(false);
    // One picked meanwhile is the one that comes.
    await drag(card, 200);
    card.card._gridRun.turn(1);
    await card.settle(FRAME);
    card.card._day.slideToDay(on(40));
    await card.settle(DONE);
    expect(asked(card)).toBe(localKey(on(40)));
    await loads.end();
    expect(card.card._day.dayPending).toBe(false);
    expect(asked(card)).toBe(localKey(on(40)));
    expect(seen(card)).toEqual(days(40, 1));
  });

  it('is the one somebody asked for last, by a swipe or by name', async () => {
    const card = await slid({ view: 'month' });
    card.card._day.openDay(on(1));
    await card.settle(DONE);
    const loads = heldBack(card);
    // A swipe over a day that was picked and still loads goes before it.
    card.card._day.slideToDay(on(40));
    await card.settle(DONE);
    expect(asked(card)).toBe(localKey(on(40)));
    await drag(card, 200);
    expect(asked(card)).toBe(localKey(on(2)));
    await loads.end();
    expect(seen(card)).toEqual(days(2, 1));
    // Back to one that was left by name.
    card.card._day.slideToDay(on(3));
    await card.settle(DONE);
    await drag(card, -200);
    expect([asked(card), ...seen(card)]).toEqual([localKey(on(2)), name(2)]);
    // The one it is, asked for while the days are off to another.
    card.card._gridRun.turn(1);
    await card.settle(FRAME);
    card.card._day.slideToDay(on(2));
    await card.settle(DONE);
    expect([asked(card), ...seen(card)]).toEqual([localKey(on(2)), name(2)]);
  });

  describe('asked for by name while the days move', () => {
    const wheel = (card: Mounted, deltaX: number) =>
      card.area().dispatchEvent(new WheelEvent('wheel', { deltaX, cancelable: true }));
    const [HERE, FAR] = [1, 40];
    const pick = (card: Mounted, day: number) => card.card._day.slideToDay(on(day));

    it.each([
      // Away and back to the one there was: what was on its way before both is nobody's any more.
      [
        'twice, back where it began',
        HERE,
        async (card: Mounted) => {
          card.card._gridRun.turn(1);
          await card.settle(FRAME);
          pick(card, FAR);
          await card.settle(FRAME);
          pick(card, HERE);
        },
      ],
      [
        'with a tap on the days after it',
        FAR,
        async (card: Mounted) => {
          card.card._gridRun.turn(1);
          await card.settle(FRAME);
          pick(card, FAR);
          new Finger(card).lifts();
        },
      ],
      [
        'with a finger up or down after it',
        FAR,
        async (card: Mounted) => {
          card.card._gridRun.turn(1);
          await card.settle(FRAME);
          pick(card, FAR);
          const finger = new Finger(card);
          await finger.goes(0, 3, 60);
          finger.lifts('touchcancel');
        },
      ],
      [
        'before a swipe back to the one drawn',
        HERE,
        async (card: Mounted) => {
          card.card._gridRun.turn(1);
          await card.settle(FRAME);
          pick(card, FAR);
          await card.settle(DONE);
          await drag(card, -200);
        },
      ],
      [
        'within a wheel that goes on',
        2,
        async (card: Mounted) => {
          wheel(card, 60);
          await card.settle(FRAME);
          pick(card, FAR);
          await card.settle(FRAME);
          wheel(card, 120);
        },
      ],
      [
        'before a wheel that a tap ends',
        2,
        async (card: Mounted) => {
          pick(card, FAR);
          await card.settle(FRAME);
          wheel(card, 200);
          await card.settle(FRAME);
          new Finger(card).lifts();
        },
      ],
      [
        'as a wheel ends',
        FAR,
        async (card: Mounted) => {
          wheel(card, 60);
          wheel(card, 120);
          await card.settle(FRAME);
          pick(card, FAR);
        },
      ],
    ])('%s: the one asked for last comes', async (_name, day, go) => {
      const card = await opened({ view: 'month' });
      const loads = heldBack(card);
      await go(card);
      await card.settle(DONE);
      expect(asked(card)).toBe(localKey(on(day)));
      await loads.end();
      await card.settle(DONE);
      expect([asked(card), ...seen(card)]).toEqual([localKey(on(day)), name(day)]);
      expect(card.card._day.dayPending).toBe(false);
    });
  });

  it('says that a day beside it is empty once every calendar answered for it', async () => {
    const lone = EACH_DAY.filter(({ summary }) => summary !== name(2));
    const says = async (over: object) => {
      const card = await opened(over, lone);
      const notes = [...card.card.shadowRoot.querySelectorAll('.grid-head .day-empty')];
      card.card.remove();
      return notes.length;
    };
    const both = [
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben', calendars: [DOWN] },
    ];
    expect(await says({ view: 'month' })).toBe(1);
    expect(await says({ view: 'month', profiles: both })).toBe(0);
  });

  it('draws each day once as it comes, and the ones there stay as they are', async () => {
    const card = await opened();
    const was = card.block(name(2));
    await drag(card, 200);
    expect(seen(card)).toEqual(days(2, 1));
    expect(card.block(name(2))).toBe(was);
  });
});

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
    let presses = 0;
    for (; first.isConnected && presses < 20; presses += 1) {
      press('ArrowRight');
      await card.settle(33);
      held.add(root.activeElement);
      expect(root.activeElement.closest('[aria-hidden]')).toBeNull();
    }
    expect(first.isConnected).toBe(false);
    // Once that date is gone another in view has the focus, or the days as a whole, and nothing else.
    for (const each of held) {
      expect(each === card.area() || dayAddOn(each) !== undefined).toBe(true);
    }
    const runs = vi.spyOn(card.card, '_activate').mockImplementation(() => {});
    await card.settle(DONE);
    expect(focused()).toBe(on(presses + 2).getDate());
    expect(seen(card)).toEqual(days(presses));
    press('ArrowRight');
    await card.settle(DONE);
    expect(focused()).toBe(on(presses + 3).getDate());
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
    }
    expect(card.area().scrollLeft).toBe(0);
    click(card, layout === 'Day' ? '.mode-button[aria-haspopup]' : '.view-switcher-pill');
    await press(card, layout === 'Day' ? '[data-mode="days"]' : '[data-view="time_grid"][role]');
    expect(card.card._gridRun.slides).toBe(true);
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
        const finger = new Finger(card);
        await finger.goes(80, 2);
        finger.lifts();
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
    else await card.settle(100);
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
    const { _gridRun: run } = card.card;
    // In the order they are read, from the right.
    const inOrder = () => seen(card, 10).reverse();
    expect(inOrder()).toEqual(days(0));
    await drag(card, 100);
    expect(inOrder()).toEqual(days(1));
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(inOrder()).toEqual(days(4));
    // Another direction is the same day at the other end of the area.
    card.card.style.direction = '';
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(run.slides).toBe(true);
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
    const finger = await drag(card, 290, false);
    expect(draws).not.toHaveBeenCalled();
    finger.lifts();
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

describe('only the days in view are there to see', () => {
  /** The days that lie under the hours or past the area's other side. */
  const under = (card: Mounted): Element[] => {
    const isRtl = card.card.style.direction === 'rtl';
    const [from, until] = isRtl ? [350, 360] : [40, 50];
    return [...card.card.shadowRoot.querySelectorAll('.grid-day-body')].filter((body: Element) => {
      const { left, right } = body.getBoundingClientRect();
      return left < until && right > from;
    });
  };
  /** What stands over the hours' column with a ground of its own, by the stylesheet. */
  const grounds = declarations(cardStyles.cssText)
    .filter(({ property }) => property === '--calendar-card-pinned-ground')
    .flatMap(({ selectors }) => selectors);

  it.each([
    ['of several', {}, {}],
    ['of a single one', ONE, {}],
    ['from right to left', ONE, { rtl: true }],
    ['in lanes', { time_grid: { ...ONE.time_grid, lanes: true } }, {}],
    ['of an opened one', { view: 'month' }, { opens: true }],
  ])(
    '%s: at rest, under a finger and on their way',
    async (_name, config, { rtl, opens }: { rtl?: boolean; opens?: boolean }) => {
      const card = await slid(config);
      if (rtl) {
        card.card.style.direction = 'rtl';
        card.card.requestUpdate();
        await card.settle(DONE);
      }
      if (opens) {
        card.card._day.openDay(on(0));
        await card.settle(DONE);
      }
      expect(card.card._gridRun.slides).toBe(true);
      // Those beside them are drawn, and lie where the hours stand, which cover them with the card's ground.
      const isCovered = (): void => {
        expect(under(card).length).toBeGreaterThan(0);
        // As the browser tells of the area's size, which happy-dom has none of.
        card.card._scroll.measureArea();
        expect(card.area().hasAttribute('data-scrolled-beside')).toBe(true);
      };
      isCovered();
      const finger = new Finger(card);
      await finger.goes(60, 5);
      isCovered();
      finger.lifts();
      await card.settle(60);
      isCovered();
      await card.settle(DONE);
      isCovered();
    },
  );

  it('with a ground under the hours, the dates and the all-day rows', () => {
    const beside = '.content-container[data-scrolled-beside] ';
    expect(grounds).toEqual(
      expect.arrayContaining([
        `${beside}.grid-axis`,
        `${beside}.axis-pinned > .grid-head::before`,
        `${beside}.axis-pinned > .grid-allday-row::before`,
      ]),
    );
  });
});
