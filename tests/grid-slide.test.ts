/**
 * Grid's days as they slide sideways (backlog item 1051): where a finger, a wheel, ‹ › and a picked date
 * leave them, what is drawn meanwhile, and which day a press writes on.
 *
 * Every day has an event named after it, so what is read here is the day as drawn. Where it is drawn comes
 * from its column and how far the days are scrolled, as a browser lays them out (`whole-day-card.ts`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type HourEvent, column, wholeDayCard } from './helpers/whole-day-card';
import { dayAddOn, findDayHit } from '../src/rendering/activation';
import { seenIn } from '../src/rendering/veil';
import { byColumn } from '../src/todos/grid';
import { getLocalDateKey as localKey } from '../src/utils/dates';
import { clearPageStore } from '../src/utils/events';
import { blockSpanPct } from '../src/utils/grid';
import * as Zone from '../src/utils/zone';
import { setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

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

/** A Tuesday, and the days from it on. */
const on = (day: number, hour = 0, minute = 0) => new Date(2026, 5, 16 + day, hour, minute);
const name = (day: number) => `On ${on(day).getMonth() + 1}/${on(day).getDate()}`;
const EACH_DAY: HourEvent[] = Array.from({ length: 160 }, (_, at) => at - 80).map((day) => ({
  summary: name(day),
  start: on(day, 9),
  end: on(day, 10),
}));

/** How long the card draws day after day once the days rest, and moves them. */
const DONE = 1200;

type Mounted = Awaited<ReturnType<typeof wholeDayCard>>;

/** The days in view by what is drawn in each, in their order across the card, and how wide the hour axis is after them. */
const seen = ({ card }: Mounted, end = 0): string[] =>
  [...card.shadowRoot.querySelectorAll('.grid-day-body')]
    .map((body: Element) => ({
      left: body.getBoundingClientRect().left,
      says: body.querySelector('.grid-event .event-title')?.textContent?.trim() ?? 'nothing',
    }))
    .filter(({ left }) => left >= 50 - end && left < 350 - end)
    .sort((one, other) => one.left - other.left)
    .map(({ says }) => says);
const days = (first: number, count = 3) =>
  Array.from({ length: count }, (_, at) => name(first + at));
const drawn = ({ card }: Mounted): number =>
  card.shadowRoot.querySelectorAll('.grid-day-body').length;

const touch = (area: HTMLElement, type: string): void => {
  const each = { identifier: 1, target: area };
  area.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { changedTouches: [each] }));
};

/** A finger takes the days so many pixels on, and lifts once they stand. */
const drag = async (card: Mounted, by: number, lifts = true): Promise<void> => {
  const area = card.area();
  touch(area, 'touchstart');
  for (let step = 0; step < 10; step += 1) {
    area.scrollLeft += by / 10;
    await card.settle(16);
  }
  await card.settle(200);
  if (!lifts) return;
  touch(area, 'touchend');
  await card.settle(DONE);
};

/** Holds back what the card asks for from here on, until told to let it all in. */
const heldBack = (card: Mounted) => {
  const { hass } = card.card;
  const load = hass.callApi;
  const waits: Array<() => void> = [];
  hass.callApi = async (...args: unknown[]) => {
    await new Promise<void>((then) => waits.push(then));
    return load(...args);
  };
  return {
    end: async () => {
      while (waits.length > 0) {
        for (const then of waits.splice(0)) then();
        await card.settle(DONE);
      }
    },
  };
};

const slid = async (config: object = {}, events: ReadonlyArray<HourEvent> = EACH_DAY) => {
  const card = await wholeDayCard(events, config);
  await card.settle(DONE);
  return card;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(on(0, 12));
});

afterEach(() => {
  // A card in another time zone leaves the page's behind.
  Zone.use(undefined);
  setZoneImporter(undefined);
  document.body.replaceChildren();
  localStorage.clear();
  clearPageStore();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('what is drawn', () => {
  it('is the page alone at first, and then as many days on either side', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    expect(drawn(card)).toBe(3);
    // An update before that is on the screen draws a page still.
    card.card.requestUpdate();
    await card.card.updateComplete;
    expect(card.card.shadowRoot.querySelector('.slides')).toBeNull();
    await card.settle(DONE);
    expect(drawn(card)).toBe(9);
    expect(seen(card)).toEqual(days(0));
  });

  it('holds each day’s own events, however far the days have gone', async () => {
    const card = await slid();
    for (let at = 1; at <= 4; at += 1) {
      await drag(card, 500);
      expect(seen(card)).toEqual(days(5 * at));
    }
    const all = [...card.card.shadowRoot.querySelectorAll('.grid-day-body')];
    expect(all.filter((body) => !body.querySelector('.grid-event'))).toEqual([]);
  });

  it('slides where a day holds nothing, in view or beside it', async () => {
    const some = EACH_DAY.filter((_each, at) => at % 3 !== 0);
    const card = await slid({}, some);
    const named = (first: number) =>
      days(first).map((each) => (some.some(({ summary }) => summary === each) ? each : 'nothing'));
    expect(drawn(card)).toBe(9);
    for (let first = 1; first < 6; first += 1) {
      await drag(card, 100);
      expect(seen(card)).toEqual(named(first));
      expect(card.card._gridRun.slides).toBe(true);
    }
  });

  it('goes on sliding while the days it comes to are still loading', async () => {
    const card = await slid();
    const waits = heldBack(card);
    for (let slides = 0; slides < 4; slides += 1) {
      await drag(card, 1000);
      expect(card.card._gridRun.slides).toBe(true);
      expect(seen(card)).toHaveLength(3);
    }
    expect(seen(card)).toEqual(['nothing', 'nothing', 'nothing']);
    await waits.end();
    expect(seen(card)).toEqual(days(40));
  });

  it('is drawn before ‹ and › move it, and not again until it rests', async () => {
    const card = await slid();
    const update = vi.spyOn(card.card, 'performUpdate');
    card.card._pages.turnPage(1);
    await card.settle(150);
    expect(card.area().scrollLeft % 100).not.toBe(0);
    expect(update).not.toHaveBeenCalled();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
  });

  it('leaves the elements of the days that stay as they are', async () => {
    const card = await slid();
    const of = (day: number) => card.block(name(day));
    const had = of(2);
    await drag(card, 200);
    expect(of(2)).toBe(had);
  });
});

describe('where the days rest', () => {
  it('is any day a finger leaves them near, which the card’s page then starts with', async () => {
    const card = await slid();
    await card.scroll(500);
    await drag(card, 120);
    expect(seen(card)).toEqual(days(1));
    expect(card.card._pages.pageShown).toBe('2026-06-17');
    expect(card.top()).toBe(500);
    await drag(card, -420);
    expect(seen(card)).toEqual(days(-3));
    expect(card.card._pages.pageShown).toBe('2026-06-13');
  });

  it('is not where the browser scrolls them by itself', async () => {
    const card = await slid();
    card.area().scrollLeft += 200;
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
    expect(card.card._pages.pageShown).toBeNull();
  });

  it('is not the start of all days, where something puts them there under a finger', async () => {
    const card = await slid();
    touch(card.area(), 'touchstart');
    card.area().scrollLeft += 100;
    await card.settle(40);
    card.area().scrollLeft = 0;
    await card.settle(40);
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
  });

  it.each([
    ['‹ moves them', -3, ({ card }: Mounted) => card._pages.turnPage(-1)],
    [
      'they land after a finger',
      1,
      async (card: Mounted) => {
        touch(card.area(), 'touchstart');
        card.area().scrollLeft += 80;
        await card.settle(40);
        touch(card.area(), 'touchend');
      },
    ],
  ])('is where they were going as they get another box while %s', async (_name, first, go) => {
    const card = await slid();
    await go(card);
    await card.settle(60);
    expect(card.area().scrollLeft % 100).not.toBe(0);
    const old = card.area();
    const next = old.cloneNode(false) as HTMLElement;
    next.append(...old.childNodes);
    old.replaceWith(next);
    card.card._gridRun.sync();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(first));
    expect(card.card._pages.pageShown).toBe(localKey(on(first)));
  });

  it('is where › takes them, and no later for a mouse pressed on the way', async () => {
    const card = await slid();
    card.card._pages.turnPage(1);
    await card.settle(100);
    const down = Object.assign(new Event('pointerdown', { bubbles: true }), {
      pointerType: 'mouse',
      pointerId: 1,
      button: 0,
    });
    card.area().dispatchEvent(down);
    await card.settle(200);
    expect(card.card._gridRun._track.glides).toBe(false);
    expect(seen(card)).toEqual(days(3));
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
    expect(card.card._pages.pageShown).toBe(localKey(on(3)));
    expect(drawn(card)).toBeGreaterThanOrEqual(9);
  });

  it.each([true, false])(
    'is a day on for a wheel, unless the card leaves first: %s',
    async (stays) => {
      const card = await slid();
      const area = card.area();
      // As where a finger can scroll it too, so the wheel is left to the browser at first.
      area.style.overflowX = 'auto';
      const at = area.scrollLeft;
      area.dispatchEvent(new WheelEvent('wheel', { deltaX: 100, bubbles: true, cancelable: true }));
      if (!stays) card.card.remove();
      await card.settle(DONE);
      expect(area.scrollLeft - at).toBe(stays ? 100 : 0);
    },
  );

  it('is the page of a date picked while they were on their way to another', async () => {
    const card = await slid();
    card.card._pages.turnPage(1);
    await card.settle(100);
    card.card._pages.goToPickedDate(localKey(on(1)));
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
    expect(card.card._pages.pageShown).toBeNull();
  });

  it('is the page after a date picked, by a › pressed before that is loaded', async () => {
    const card = await slid();
    const waits = heldBack(card);
    card.card._pages.goToPickedDate(localKey(on(60)));
    await card.settle(100);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    await waits.end();
    expect(card.card._pages.pageShown).toBe(localKey(on(63)));
    expect(seen(card)).toEqual(days(63));
  });

  it('is where ‹ and › were taking them, though a finger came before they set off', async () => {
    const card = await slid();
    for (let press = 0; press < 3; press += 1) card.card._pages.turnPage(1);
    await card.settle(20);
    touch(card.area(), 'touchstart');
    await card.settle(100);
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(9));
    expect(card.card._pages.pageShown).toBe(localKey(on(9)));
  });

  it('has every event of a date picked fitted anew, in elements another day had', async () => {
    const card = await slid();
    const { _grid: grid, _gridRun: run } = card.card;
    const fit = grid.syncGridDisclosureSafety.bind(grid);
    const had = run._page;
    const fits: Array<unknown[]> = [];
    grid.syncGridDisclosureSafety = (...args: unknown[]) => {
      if (run._page !== had) fits.push(args);
      fit(...args);
    };
    card.card._pages.goToPickedDate('2026-08-01');
    await card.settle(DONE);
    // The days beside them come in after, and leave them as they are.
    expect(fits[0]).toEqual([true]);
    expect(fits).toContainEqual([true, true]);
  });

  it('is no page of the card’s until its events are at hand', async () => {
    const card = await slid();
    const { _pages: pages } = card.card;
    const waits = heldBack(card);
    for (let slides = 0; slides < 4; slides += 1) await drag(card, 1000);
    const page = pages.pageShown;
    expect(page).not.toBe('2026-07-26');
    // What is drawn by the page goes by it, not by where the days are.
    expect(localKey(pages.pageRange(page).start)).toBe(page ?? '2026-06-16');
    await waits.end();
    expect(pages.pageShown).toBe('2026-07-26');
    expect(seen(card)).toEqual(days(40));
  });

  it('is not where the days stood before a change of what is around them', async () => {
    const card = await slid();
    card.card._reading.hold();
    await drag(card, 100);
    card.card._reading._given = null;
    card.card._reading._put(card.area(), null, 0);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
  });

  it('is not left while the finger is still on them', async () => {
    const card = await slid();
    await drag(card, 130, false);
    await card.settle(DONE);
    expect(card.card._pages.pageShown).toBeNull();
    expect(card.area().scrollLeft % 100).toBe(30);
  });

  it('is a whole page on by ›, and home by the button between', async () => {
    const card = await slid();
    await drag(card, 100);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(4));
    // Each press counts, those while the days still move too, and none of them brings an empty place.
    const gaps: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) {
      if ([0, 4, 8].includes(frame)) card.card._pages.turnPage(-1);
      await card.settle(16);
      const lefts = [...card.card.shadowRoot.querySelectorAll('.grid-day-body')].map(
        (body: Element) => body.getBoundingClientRect().left,
      );
      if (!lefts.some((left) => left <= 51) || !lefts.some((left) => left >= 250)) gaps.push(frame);
    }
    expect(gaps).toEqual([]);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(-5));
    card.card._pages.turnHome();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
    expect(card.card._pages.pageShown).toBeNull();
  });

  it('is where the week starts, by ‹ and › on a card that opens on it', async () => {
    const week = { start_date: 'start_of_week', first_day_of_week: 'monday', days_to_show: 7 };
    const card = await slid(
      {
        ...week,
        time_grid: { mode: 'days', days: { min_days_to_show: 7, min_days_fallback: 'cramp' } },
      },
      [],
    );
    const first = () => card.card._pages.pageShown;
    const step = 300 / 7;
    await drag(card, 3 * step);
    expect(first()).toBe('2026-06-18');
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(first()).toBe('2026-06-22');
    await drag(card, 2 * step);
    card.card._pages.turnPage(-1);
    await card.settle(DONE);
    expect(first()).toBe('2026-06-22');
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(first()).toBe('2026-06-29');
  });

  it('goes on past the end of what was laid for them', async () => {
    const far = [1819, 1820, 1821, 1822, 1823].map((day) => ({
      summary: `Far ${day}`,
      start: on(day, 9),
      end: on(day, 10),
    }));
    const card = await slid({}, far);
    const start = card.area().scrollLeft;
    card.card._gridRun._goTo(1830 + 1820);
    await card.settle(DONE);
    expect(seen(card)).toEqual(['Far 1820', 'Far 1821', 'Far 1822']);
    expect(card.area().scrollLeft).toBe(start);
    await drag(card, 100);
    expect(seen(card)).toEqual(['Far 1821', 'Far 1822', 'Far 1823']);
  });
});

describe('a press', () => {
  it('writes on the day it is let go over, wherever the days have gone', async () => {
    const card = await slid();
    await drag(card, 400);
    const press = await card.press(card.block(name(4))!, [column(0), 130 + 9 * 60 - card.top()]);
    await press.move(column(2), 130 + 9 * 60 - card.top());
    expect(press.shown()?.start.toDateString()).toBe(on(6).toDateString());
    expect((await press.release()).start.toDateString()).toBe(on(6).toDateString());
  });

  it.each([true, false])('takes hold of an event only while the days stand: %s', async (stand) => {
    const card = await slid();
    card.card._pages.turnPage(1);
    await card.settle(stand ? DONE : 100);
    expect(card.card._gridRun.stands).toBe(stand);
    const block = card.block(name(4))!;
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(block, [column(1), y], false);
    await press.move(column(2), y);
    expect(press.shown() !== undefined).toBe(stand);
    await card.settle(DONE);
    expect(press.shown()?.start.toDateString()).toBe(stand ? on(5).toDateString() : undefined);
    expect((await press.release())?.start.toDateString()).toBe(
      stand ? on(5).toDateString() : undefined,
    );
    expect(seen(card)).toEqual(days(3));
  });

  it('stays on the day shown where the browser scrolls the days by itself', async () => {
    const card = await slid();
    const at = card.area().scrollLeft;
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(0))!, [column(0), y]);
    await press.move(column(2), y);
    // As WebKit does past the edge, and tells of in the next frame: let go before that.
    card.area().scrollLeft += 200;
    expect((await press.release()).start.toDateString()).toBe(on(2).toDateString());
    expect(card.area().scrollLeft).toBe(at);
  });

  it('leaves a new event drawn as days come in beside those in view, and no longer', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    const context = () => card.card._edits.draftContext();
    const had = context();
    await card.settle(DONE);
    expect(drawn(card)).toBe(9);
    expect(context()).toBe(had);
    await drag(card, 100);
    expect(context()).not.toBe(had);
  });

  it('draws a new all-day event on its day, whatever is drawn before it', async () => {
    const card = await slid();
    const { _edits: edits } = card.card;
    edits.newShown = {
      times: { allDay: true, start: on(1), end: on(1) },
      title: 'Trip',
      context: edits.draftContext(),
      inPopover: true,
      saved: false,
      arrived: false,
    };
    edits.paintNew();
    await card.settle(50);
    const drawnIn = (selector: string) =>
      [...card.card.shadowRoot.querySelectorAll(selector)].map((each: HTMLElement) =>
        parseInt(each.style.gridColumn, 10),
      );
    const [first] = drawnIn('.grid-day-header:not([aria-hidden])');
    expect(drawnIn('.grid-new-event .grid-banner, .grid-banner.grid-new-event')).toEqual([
      first + 1,
    ]);
  });

  it('writes nothing where it is let go off the card', async () => {
    const card = await slid();
    await drag(card, 100);
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(1))!, [column(0), y]);
    await press.move(column(2), y);
    await press.move(900, y);
    expect(await press.release()).toBeUndefined();
    expect(seen(card)).toEqual(days(1));
  });

  it('writes the hour and the day of the card’s own time zone', async () => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const card = await slid();
    const { hass } = card.card;
    // Noon here is the first minute of the next day there, and 9:00 is 21:00.
    card.card.hass = {
      ...hass,
      locale: { ...hass.locale, time_zone: 'server' },
      config: { ...hass.config, time_zone: 'Pacific/Auckland' },
    };
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
    await drag(card, 200);
    expect(seen(card)).toEqual(days(3));
    expect(card.card._pages.pageShown).toBe('2026-06-19');
    await card.scroll(900);
    const y = 60 + 21 * 60 + 10 - card.top();
    const press = await card.press(card.block(name(3))!, [column(0), y]);
    await press.move(column(2), y);
    expect((await press.release()).start).toEqual(on(5, 9));
  });

  it('has no day drawn beside it while it is held', async () => {
    const card = await wholeDayCard(EACH_DAY);
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(0))!, [column(0), y]);
    const had = drawn(card);
    await press.hold(DONE);
    expect(drawn(card)).toBe(had);
    expect(had).toBeLessThan(9);
    await press.release();
    await card.settle(DONE);
    expect(drawn(card)).toBe(9);
  });
});

describe('the keyboard', () => {
  it('goes on past the last date in view, to the one after it', async () => {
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

describe('as something else is drawn for a while', () => {
  it('lets go of the days, and goes on from where they were', async () => {
    const card = await slid();
    await drag(card, 100);
    const { _calendarFilter: filter, _gridRun: run, _pages: pages } = card.card;
    filter.setAllCalendars(false);
    await card.card.updateComplete;
    expect(card.card.shadowRoot.querySelector('.days-slide')).toBeNull();
    await card.settle(DONE);
    expect(card.card.shadowRoot.querySelector('.grid-container')).toBeNull();
    expect(run.slides).toBe(false);
    // Without the days there is nothing to scroll.
    card.area().scrollLeft = 0;
    filter.setAllCalendars(true);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
    pages.turnPage(1);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(4));
  });

  it('has them back in place after a draw that found them elsewhere', async () => {
    const card = await slid();
    const { scrollLeft } = card.area();
    vi.spyOn(card.area(), 'dispatchEvent').mockReturnValue(true);
    card.area().scrollLeft = 0;
    card.card.requestUpdate();
    await card.settle(50);
    expect(card.area().scrollLeft).toBe(scrollLeft);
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
      'a finger has flung them',
      1,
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

describe('the all-day rows', () => {
  const trip = (at: number, first: number, until: number) => ({
    summary: `Trip ${at}`,
    start: on(first),
    end: on(until),
  });
  /** Days 4 and 5 have three rows, and the ones the card opens on have one. */
  const TRIPS = [trip(1, 4, 6), trip(2, 4, 6), trip(3, 4, 6)];
  const rows = ({ card }: Mounted): number =>
    new Set(
      [...card.shadowRoot.querySelectorAll('.grid-allday-band .grid-banner')].map(
        (each: HTMLElement) => each.style.gridRow,
      ),
    ).size;

  it('hold a bar over several days in one piece on either side of what is in view', async () => {
    const card = await slid({}, [...EACH_DAY, trip(1, 2, 6)]);
    const spans = (): number[] =>
      [...card.card.shadowRoot.querySelectorAll('.grid-allday-band .grid-banner')]
        .map((each: HTMLElement) => each.style.gridColumn.match(/\d+/g)!.map(Number))
        .sort(([one], [other]) => one - other)
        .map(([, span]) => span);
    // Cut at the edge of what is in view, as at a page's, and joined where the days rest.
    expect(spans()).toEqual([1, 3]);
    await drag(card, 200);
    expect(spans()).toEqual([3, 1]);
    await drag(card, -100);
    expect(spans()).toEqual([2, 2]);
  });

  it('are as many as the days in view need, and stay so until the days rest', async () => {
    const card = await slid({}, [...EACH_DAY, trip(0, 0, 2), ...TRIPS]);
    expect(rows(card)).toBe(1);
    await drag(card, 380, false);
    expect(rows(card)).toBe(1);
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(4));
    expect(rows(card)).toBe(3);
  });
});

describe('the keyboard', () => {
  it('keeps focus in view as the day that had it leaves', async () => {
    const card = await slid();
    card.block(name(0))!.focus();
    await drag(card, 300);
    expect(card.card.shadowRoot.activeElement).toBe(card.block(name(3)));
  });

  it('goes to nothing out of view', async () => {
    const card = await slid();
    const stops = (day: number) => card.block(name(day))!.getAttribute('tabindex');
    expect([-1, 0, 2, 3].map(stops)).toEqual(['-1', '0', '0', '-1']);
    await drag(card, 100);
    expect([0, 1, 3, 4].map(stops)).toEqual(['-1', '0', '0', '-1']);
  });

  it('goes to no all-day event out of view, nor to a count of them', async () => {
    const trips = [-2, 1, 4].flatMap((day) =>
      [1, 2, 3, 4, 5].map((at) => ({
        summary: `Trip ${at} from ${day}`,
        start: on(day),
        end: on(day + 2),
      })),
    );
    const card = await slid({}, [...EACH_DAY, ...trips]);
    const stops = () =>
      [
        ...card.card.shadowRoot.querySelectorAll(
          '.grid-allday-band :is([tabindex], button), .grid-allday-band > [tabindex]',
        ),
      ]
        .filter((each: HTMLElement) => each.tabIndex >= 0)
        .map((each: HTMLElement) => each.closest('[aria-hidden]'));
    expect(stops().length).toBeGreaterThan(0);
    expect(stops().filter((hidden) => hidden !== null)).toEqual([]);
    const all = card.card.shadowRoot.querySelectorAll('.grid-allday-band > [aria-hidden]');
    expect(all.length).toBeGreaterThan(0);
    await drag(card, 300);
    expect(stops().length).toBeGreaterThan(0);
    expect(stops().filter((hidden) => hidden !== null)).toEqual([]);
  });
});

it('finds the days a to-do is drawn on by their column', () => {
  const day = (column: string) => {
    const each = document.createElement('div');
    each.style.gridColumn = column;
    return each;
  };
  const [one, other] = [day('7'), day('8 / span 1')];
  expect([...byColumn([one, other])]).toEqual([
    [5, one],
    [6, other],
  ]);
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

describe('the days slide as well', () => {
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
    const lanes = {
      mode: 'days',
      lanes: true,
      days: { min_days_to_show: 3, min_day_width: '20px' },
    };
    const card = await slid({
      time_grid: lanes,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
        { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
      ],
    });
    expect(card.card._lanes.lanesDrawn).toHaveLength(2);
    await goesAround(card);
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

  it('a single one at a time, with its date, its week and what is said of it', async () => {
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
      const [note, ...others] = root.querySelectorAll(
        '.grid-day-undated:not([aria-hidden]) .week-number',
      );
      expect(others).toEqual([]);
      return note.textContent;
    };
    expect(stands(0)).toBe('25');
    const plays = vi.spyOn(card.card._swipe, '_play');
    await drag(card, 300);
    expect(stands(1)).toBe('25');
    expect(plays).not.toHaveBeenCalled();
    // Thursday to Monday, and the week over it with it.
    card.card._pages.turnPage(1);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    expect(stands(3)).toBe('25');
    await drag(card, 900);
    expect(stands(6)).toBe('26');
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
    expect(card.card.shadowRoot.querySelectorAll('.grid-band-lanes')).toHaveLength(3);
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
