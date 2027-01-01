/**
 * Grid's days as they slide sideways (backlog item 1051): where a finger, a wheel, ‹ › and a picked date
 * leave them, what is drawn meanwhile, and which day a press writes on.
 *
 * Every day has an event named after it, so what is read here is the day as drawn. Where it is drawn comes
 * from its column and how far it is shifted, as a browser lays them out (`whole-day-card.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { playsOn, shiftOf } from './helpers/motions';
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
  touch,
} from './helpers/slid-card';
import { AREA, HEAD, column, wholeDayCard } from './helpers/whole-day-card';
import * as Constants from '../src/config/constants';
import { seenIn } from '../src/rendering/veil';
import { byColumn } from '../src/todos/grid';
import { getLocalDateKey as localKey } from '../src/utils/dates';
import { setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

vi.hoisted(() => {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

const subgrid = vi.hoisted(() => ({ supported: true }));
vi.mock('../src/utils/lanes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/lanes')>()),
  supportsSubgrid: () => subgrid.supported,
}));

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

  it('comes in one draw, and after a turn in the one as it sets out', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    const counts: number[] = [];
    const { card: element } = card;
    const { updated } = element;
    element.updated = function (...args: unknown[]) {
      updated.apply(this, args);
      if (counts[counts.length - 1] !== drawn(card)) counts.push(drawn(card));
    };
    await card.settle(DONE);
    expect(counts).toEqual([9]);
    // A page further the three after those come while the days are on their way.
    counts.length = 0;
    element._pages.turnPage(1);
    await card.settle(100);
    expect(element._gridRun._track.glides).toBe(true);
    expect(counts).toEqual([12]);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
    expect(counts).toEqual([12]);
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

  it('is drawn before ‹ and › move it, and not again until the browser has the slide', async () => {
    const card = await slid();
    const update = vi.spyOn(card.card, 'performUpdate');
    const first = card.block(name(0))!.closest<HTMLElement>('.grid-day-body')!;
    card.card._pages.turnPage(1);
    await card.settle(20);
    expect(playsOn(first)).toBe(1);
    expect(shiftOf(first)).toBeLessThan(0);
    expect(update).not.toHaveBeenCalled();
    await card.settle(40);
    expect(update).toHaveBeenCalled();
    update.mockClear();
    // Nothing as they come to rest.
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
    expect(update).not.toHaveBeenCalled();
  });

  it('stands by layout alone once it rests, with no layer of its own', async () => {
    const card = await slid();
    const styled = () =>
      [...card.card.shadowRoot.querySelectorAll('.content-container *')].filter((each) =>
        /transform|will-change/.test(each.getAttribute('style') ?? ''),
      );
    const finger = new Finger(card);
    await finger.goes(160);
    expect(styled().length).toBeGreaterThan(0);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
    expect(styled()).toEqual([]);
    expect(card.area().scrollLeft).toBe(0);
  });

  it('leaves the elements of the days that stay as they are', async () => {
    const card = await slid();
    const of = (day: number) => card.block(name(day));
    const had = of(2);
    await drag(card, 200);
    expect(of(2)).toBe(had);
  });
});

describe('the gutter between the days', () => {
  /** A day's width as drawn, after the gap alone moves by 20 px. */
  async function afterGapMoves(
    config?: Record<string, unknown>,
  ): Promise<{ before: number; after: number }> {
    const card = await slid(config);
    const grid = () => card.card.shadowRoot.querySelector('.grid-container.slides') as HTMLElement;
    const dayOf = () =>
      Number(/repeat\(\d+, ([\d.]+)px\)/.exec(grid().style.gridTemplateColumns)![1]);
    const before = dayOf();
    const gap = Number.parseFloat(getComputedStyle(grid()).columnGap) || 0;
    grid().style.columnGap = `${gap + 20}px`;
    card.card._gridRun.sync();
    await card.card.updateComplete;
    return { before, after: dayOf() };
  }

  afterEach(() => {
    subgrid.supported = true;
  });

  it('lays the days out anew when it alone moves, where the browser has no subgrids', async () => {
    // There the card resolves a gutter itself (#1826): a theme or the events area's width changes
    // the gap, which leaves the step as it was, and no update would otherwise follow.
    subgrid.supported = false;
    const { before, after } = await afterGapMoves();
    expect(after).toBeCloseTo(before - 20, 3);
  });

  it('does so with subgrids too where the gutter is not in pixels, which the card resolves', async () => {
    const { before, after } = await afterGapMoves({ time_grid: { day_spacing: '2%' } });
    expect(after).toBeCloseTo(before - 20, 3);
  });

  it('is left to the markup where it is in pixels and the browser has subgrids', async () => {
    const { before, after } = await afterGapMoves();
    expect(after).toBe(before);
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

  it('is where a finger has them, though the browser scrolls them by itself under it', async () => {
    const card = await slid();
    const finger = new Finger(card);
    await finger.goes(100);
    card.area().scrollLeft += 200;
    // Where the finger stood, and moved them no faster than a day on.
    await card.settle(200);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
  });

  it.each([
    ['‹ moves them', -3, ({ card }: Mounted) => card._pages.turnPage(-1)],
    [
      'they land after a finger',
      1,
      async (card: Mounted) => {
        const finger = new Finger(card);
        await finger.goes(80);
        await card.settle(200);
        finger.lifts();
      },
    ],
  ])('is where they were going as they get another box while %s', async (_name, first, go) => {
    const card = await slid();
    await go(card);
    await card.settle(60);
    expect(card.card._gridRun._track.glides).toBe(true);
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
      const wheel = new WheelEvent('wheel', { deltaX: 100, bubbles: true, cancelable: true });
      card.area().dispatchEvent(wheel);
      expect(wheel.defaultPrevented).toBe(true);
      expect(card.card._gridRun._track.at).toBe(1);
      if (!stays) card.card.remove();
      await card.settle(DONE);
      expect(card.card._pages.pageRequested).toBe(stays ? localKey(on(1)) : null);
      if (stays) expect(seen(card)).toEqual(days(1));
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
    expect(card.card._gridRun._track.at).toBeCloseTo(1.3);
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

  it('is years away as well, and goes on from there', async () => {
    const far = [1819, 1820, 1821, 1822, 1823].map((day) => ({
      summary: `Far ${day}`,
      start: on(day, 9),
      end: on(day, 10),
    }));
    const card = await slid({}, far);
    card.card._gridRun._goTo(1820);
    await card.settle(DONE);
    expect(seen(card)).toEqual(['Far 1820', 'Far 1821', 'Far 1822']);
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

  it('moves the days on a day at a time while held at their side edge, and writes where it is let go', async () => {
    const card = await slid();
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(0))!, [column(0), y]);
    await press.move(column(2), y);
    await press.move(340, y);
    // On its way across, or to the last day in view, nothing moves yet.
    await press.hold(400);
    expect(seen(card)).toEqual(days(0));
    await press.hold(400);
    expect(seen(card)).toEqual(days(1));
    expect(press.shown()?.start.toDateString()).toBe(on(3).toDateString());
    await press.hold(700);
    expect(seen(card)).toEqual(days(2));
    expect(press.shown()?.start.toDateString()).toBe(on(4).toDateString());
    // Back among the days, they stand.
    await press.move(column(1), y);
    await press.hold(2000);
    expect(seen(card)).toEqual(days(2));
    expect(press.shown()?.start.toDateString()).toBe(on(3).toDateString());
    expect((await press.release()).start.toDateString()).toBe(on(3).toDateString());
  });

  it.each([
    ['three days', {}, false, false],
    ['a single day', ONE, false, false],
    ['a single day, under a finger that trembles', ONE, false, true],
    ['three days, under a finger that trembles', {}, false, true],
    ['three days from right to left', {}, true, false],
  ])('keeps what it carries under it while they move on: %s', async (_, over, isRtl, trembles) => {
    const card = await slid(over);
    if (isRtl) {
      card.card.style.direction = 'rtl';
      card.card.requestUpdate();
      await card.settle(DONE);
    }
    const y = 130 + 9 * 60 - card.top();
    const own = card.block(name(0))!;
    const { left, width } = own.closest('.grid-day-body')!.getBoundingClientRect();
    const press = await card.press(own, [left + width / 2, y]);
    const edge = isRtl ? 52 : 340;
    await press.move(edge, y);
    const held = () =>
      card.card.shadowRoot.querySelector('.grid-new-event > .grid-event') as HTMLElement;
    const day = () => held().closest<HTMLElement>('.grid-day-body')!;
    const place = () => day().getBoundingClientRect().left + shiftOf(held());
    const stood = place();
    const off: number[] = [];
    const layers = new Set<string>();
    let most = 0;
    for (let frame = 0; frame < 90; frame += 1) {
      await press.hold(FRAME);
      if (trembles) await press.move(edge + (frame % 2), y);
      off.push(Math.abs(place() - stood));
      const way = Math.abs(shiftOf(day()));
      most = Math.max(most, way);
      if (way > 1) layers.add(day().style.zIndex);
    }
    expect(seen(card)).not.toContain(name(0));
    expect(most).toBeGreaterThan(50);
    expect(Math.max(...off)).toBeLessThan(1);
    // Over the day that comes in, and as any other once they rest.
    expect([...layers]).toEqual(['3']);
    await press.move(edge, y + 1);
    expect([day().style.zIndex, playsOn(held())]).toEqual(['', 0]);
    await press.release();
  });

  it('moves them on held past the card beside the days, where letting go writes nothing', async () => {
    const card = await slid();
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(0))!, [column(0), y]);
    await press.move(column(2), y);
    // Thirty pixels past the card's side, beyond where a drop would still land.
    await press.move(390, y);
    await press.hold(900);
    expect(seen(card)).toEqual(days(1));
    await press.release();
    expect(card.came).toEqual([]);
  });

  it('moves them on under the finger holding the event, once the next day is drawn', async () => {
    const card = await slid();
    const y = 130 + 9 * 60 - card.top();
    // A finger: its pointerdown comes first, then its touch, which the days hear as held.
    const press = await card.press(card.block(name(0))!, [column(0), y], false);
    touch(card.area(), 'touchstart');
    await press.hold(Constants.TIMING.HOLD_THRESHOLD + 1);
    expect(card.card._gridRun._track.held).toBe(true);
    await press.move(column(2), y);
    await press.move(340, y);
    // The day it steps to is not drawn as it asks, so it waits for a draw rather than a lift.
    vi.spyOn(
      card.card._gridRun as unknown as { _hasDrawn: () => boolean },
      '_hasDrawn',
    ).mockReturnValueOnce(false);
    await press.hold(900);
    expect(seen(card)).toEqual(days(1));
    expect(press.shown()?.start.toDateString()).toBe(on(3).toDateString());
    expect((await press.release()).start.toDateString()).toBe(on(3).toDateString());
    touch(card.area(), 'touchend');
  });

  // Of two days, a finger down has any draw add one beside them, for where it may take them.
  it.each(['an event held', 'an event carried', 'a new event drawn'])(
    'goes on over days a draw adds beside those in view: %s as the minute turns',
    async (what) => {
      const card = await slid({ days_to_show: 2, day_tap_action: { action: 'add-event' } });
      const isNew = what === 'a new event drawn';
      const y = 130 + (isNew ? 10 : 9) * 60 - card.top();
      const block = card.block(name(0))!;
      const pressed = isNew ? block.closest('.grid-day-body')! : block;
      const middle = (day: number) => {
        const { left, width } = card
          .block(name(day))!
          .closest('.grid-day-body')!
          .getBoundingClientRect();
        return left + width / 2;
      };
      const press = await card.press(pressed, [middle(0), y], false);
      touch(card.area(), 'touchstart');
      const before = drawn(card);
      const minuteTurns = async () => {
        card.card._grid.tickNowLine();
        await press.hold(50);
        expect(drawn(card)).toBeGreaterThan(before);
      };
      if (what === 'an event held') await minuteTurns();
      await press.hold(Constants.TIMING.HOLD_THRESHOLD + 1);
      if (what === 'an event carried') await press.move(middle(1) - 20, y);
      if (what !== 'an event held') await minuteTurns();
      const to = isNew ? [middle(0), y + 60] : [middle(1), y];
      await press.move(to[0], to[1]);
      expect(press.shown()?.start).toEqual(isNew ? on(0, 11) : on(1, 9));
      if (!isNew) expect((await press.release()).start).toEqual(on(1, 9));
      touch(card.area(), 'touchend');
    },
  );

  it.each([
    ['back inward', 0],
    ['back inward and down to a later hour', 2],
  ])(
    'leaves them where its steps took them, as the finger holding the event lifts %s',
    async (_, hours) => {
      const card = await slid();
      const area = card.area();
      const y = 130 + 9 * 60 - card.top();
      const finger = (type: string, x: number, at: number) => {
        const each = { identifier: 1, target: area, clientX: x, clientY: at };
        const touches = type === 'touchend' ? [] : [each];
        area.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true }), { changedTouches: [each], touches }),
        );
      };
      const press = await card.press(card.block(name(0))!, [column(0), y], false);
      finger('touchstart', column(0), y);
      await press.hold(Constants.TIMING.HOLD_THRESHOLD + 1);
      for (const x of [column(1), column(2), 340]) {
        finger('touchmove', x, y);
        await press.move(x, y);
      }
      await press.hold(1600);
      expect(seen(card)).toEqual(days(2));
      const to = y + hours * 60;
      finger('touchmove', column(1), to);
      await press.move(column(1), to);
      const written = await press.release();
      finger('touchend', column(1), to);
      await card.settle(DONE);
      expect(written.start.toDateString()).toBe(on(3).toDateString());
      expect(seen(card)).toEqual(days(2));
    },
  );

  it('keeps its time where the hours move under it once it has moved the days on', async () => {
    const card = await slid();
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(0))!, [column(0), y]);
    await press.move(column(2), y);
    await press.move(340, y);
    await press.hold(900);
    expect(seen(card)).toEqual(days(1));
    // The days it came to have an all-day event more than those it left, or one is added meanwhile.
    await card.over(HEAD + 60);
    await press.hold(100);
    expect(press.shown()).toEqual({ allDay: false, start: on(3, 9), end: on(3, 10) });
    await press.move(column(1), y + 60);
    const { start } = await press.release();
    expect(start).toEqual(on(2, 10));
  });

  it.each(['rests', 'moves before they are drawn', 'moves once they are'])(
    'saves what it shows where a row from elsewhere moves the hours after a step and the pointer %s',
    async (how) => {
      const card = await slid();
      const y = 130 + 9 * 60 - card.top();
      const press = await card.press(card.block(name(0))!, [column(0), y]);
      await press.move(column(2), y);
      await press.move(340, y);
      await press.hold(900);
      await press.move(column(1), y);
      await press.hold(900);
      const shown = { allDay: false, start: on(2, 9), end: on(2, 10) };
      expect(press.shown()).toEqual(shown);
      const seenTimes: unknown[] = [];
      const paint = card.card._edits.paintNew.bind(card.card._edits);
      vi.spyOn(card.card._edits, 'paintNew').mockImplementation(() => {
        seenTimes.push(card.card._edits.newShown.times);
        paint();
      });
      const moved = card.over(HEAD + 37);
      // A pixel aside, within its quarter hour: only the hours went up or down.
      if (how !== 'rests') {
        if (how === 'moves once they are') await card.card.updateComplete;
        await press.move(column(1) + 1, y);
      }
      await moved;
      expect(seenTimes.length).toBeGreaterThan(0);
      for (const times of seenTimes) expect(times).toEqual(shown);
      const { start, end } = await press.release();
      expect({ allDay: false, start, end }).toEqual(shown);
      expect(card.came).toHaveLength(1);
    },
  );

  describe('on a to-do', () => {
    /** A card whose next press is on a to-do of its second day, as `todos.js` hands it over. */
    const holding = async (allDay: boolean) => {
      const card = await slid();
      const drawn: Array<[Date, number]> = [];
      const host = card.card._edits._host;
      host.todoDays = () => true;
      host.todos = () => ({
        gridMove: () => ({
          key: 'parcel',
          allDay,
          start: allDay ? on(1) : on(1, 14, 10),
          title: 'Pick up the parcel',
          color: 'teal',
          draw: (at: Date, day: number) => (drawn.push([at, day]), 'Pick up the parcel'),
          open: vi.fn(),
          drop: vi.fn(),
        }),
      });
      const day = card.block(name(1))!.closest('.grid-day-body')!;
      const target = day.appendChild(document.createElement('button'));
      target.className = 'todo-target';
      const y = HEAD + 14 * 60 + 10 - card.top();
      const press = await card.press(target, [column(1), y]);
      const block = () => card.card.shadowRoot.querySelector('.grid-new-event') as HTMLElement;
      return { card, press, y, drawn, block };
    };

    it('moves the days on, and keeps its time', async () => {
      const { card, press, y, drawn, block } = await holding(false);
      await press.move(column(2), y);
      await press.move(340, y);
      await press.hold(900);
      expect(seen(card)).toEqual(days(1));
      await card.over(HEAD + 60);
      await press.hold(100);
      expect(press.shown()?.start).toEqual(on(3, 14, 10));
      const body = block().closest<HTMLElement>('.grid-day-body')!;
      expect(drawn[drawn.length - 1]).toEqual([on(3, 14, 10), Number(body.style.gridColumn) - 2]);
      expect((await press.release()).start).toEqual(on(3, 14, 10));
    });

    it('moves the hours on where it has a time, and lets them stand where it has none', async () => {
      const timed = await holding(false);
      let was = timed.card.top();
      await timed.press.move(column(1), AREA - 4);
      await timed.press.hold(1000);
      expect(timed.card.top()).toBeGreaterThan(was + 100);
      expect(+timed.press.shown()!.start).toBeGreaterThan(+on(1, 17));
      timed.card.card.remove();

      const dated = await holding(true);
      was = dated.card.top();
      await dated.press.move(column(1), AREA - 4);
      await dated.press.hold(1000);
      expect(dated.card.top()).toBe(was);
      expect(dated.press.shown()?.start).toEqual(on(1));
    });

    it('without a time, moves the days on, drawn in a band that opens for it', async () => {
      const { card, press, y, drawn, block } = await holding(true);
      await press.move(340, y);
      await press.hold(900);
      expect(seen(card)).toEqual(days(1));
      await card.over(HEAD + 60);
      expect(block().closest('.grid-allday-band')).not.toBeNull();
      expect(drawn[drawn.length - 1][0]).toEqual(on(3));
      expect((await press.release()).start).toEqual(on(3));
    });
  });

  it('from right to left, moves them on where held at their left edge', async () => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    card.card.style.direction = 'rtl';
    await card.settle(DONE);
    const inOrder = () => seen(card, 10).reverse();
    expect(inOrder()).toEqual(days(0));
    const y = 130 + 9 * 60 - card.top();
    const from = card.block(name(0))!.getBoundingClientRect();
    const press = await card.press(card.block(name(0))!, [from.left + from.width / 2, y]);
    await press.move(from.left - 100, y);
    await press.move(60, y);
    await press.hold(900);
    expect(inOrder()).toEqual(days(1));
    expect(press.shown()?.start.toDateString()).toBe(on(3).toDateString());
    expect((await press.release()).start.toDateString()).toBe(on(3).toDateString());
  });

  it('moves them back where held over the hour axis, to the first day in view', async () => {
    const card = await slid();
    const y = 130 + 9 * 60 - card.top();
    const press = await card.press(card.block(name(1))!, [column(1), y]);
    await press.move(column(0), y);
    await press.move(45, y);
    await press.hold(1600);
    expect(seen(card)).toEqual(days(-2));
    expect(press.shown()?.start.toDateString()).toBe(on(-2).toDateString());
    expect((await press.release()).start.toDateString()).toBe(on(-2).toDateString());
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
    const card = await wholeDayCard(EACH_DAY, {}, false);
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

describe('a place that is shown again', () => {
  it('has the days where they were, though it was scrolled while it was hidden', async () => {
    const heard: Array<() => void> = [];
    const { ResizeObserver } = globalThis;
    globalThis.ResizeObserver = class {
      constructor(hears: ResizeObserverCallback) {
        heard.push(() => hears([], this));
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    try {
      const card = await slid();
      await drag(card, 300);
      const area = card.card.shadowRoot.querySelector('.content-container')!;
      const was = seen(card);
      // As a browser may leave it.
      area.scrollLeft = 200;
      expect(seen(card)).not.toEqual(was);
      for (const hears of heard) hears();
      expect([seen(card), area.scrollLeft]).toEqual([was, 0]);
    } finally {
      globalThis.ResizeObserver = ResizeObserver;
    }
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
    const finger = await drag(card, 380, false);
    expect(rows(card)).toBe(1);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(4));
    expect(rows(card)).toBe(3);
  });

  it('come and go with their day, and play from where everything stood', async () => {
    const card = await slid(ONE, [...EACH_DAY, trip(0, 1, 3)]);
    const band = () =>
      card.card.shadowRoot.querySelector('.grid-allday-band') as HTMLElement | null;
    const row = () => card.card.shadowRoot.querySelector('.grid-allday-row')!;
    const entry = () => band()?.querySelector('.grid-banner, .grid-event');
    expect(band()).toBeNull();
    const plays = vi.spyOn(Element.prototype, 'animate');
    const playedOn = (element: Element, what: string) =>
      plays.mock.calls.some(
        ([frames], at) => plays.mock.contexts[at] === element && what in (frames as object),
      );
    const height = vi.mocked(
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!.get!,
    );
    const was = height.getMockImplementation()!;
    height.mockImplementation(function (this: HTMLElement) {
      return this.matches('.grid-allday-band:not(.leaves)') ? 24 : was.call(this);
    });
    card.card._pages.turnPage(1);
    await card.settle(60);
    // Its room is there in the draw the days come with, and is played open; the entry comes in with its day.
    expect(rows(card)).toBe(1);
    expect(playedOn(row(), 'transform')).toBe(true);
    expect(shiftOf(entry()!.closest<HTMLElement>('.grid-allday-band > *')!)).not.toBe(0);
    await card.settle(DONE);
    card.card._pages.turnPage(1);
    await card.settle(DONE);
    plays.mockClear();
    card.card._pages.turnPage(1);
    await card.settle(60);
    // The room is gone at once, while what was in it still leaves with its day.
    expect(band()!.classList.contains('leaves')).toBe(true);
    expect(entry()).not.toBeNull();
    expect(row().hasAttribute('data-leaves')).toBe(true);
    await card.settle(DONE);
    // Nothing of it is left for a reader, nor to see.
    expect(row().hasAttribute('data-leaves')).toBe(false);
    expect(seenIn(card.card.shadowRoot, '.grid-allday-band .grid-banner')).toEqual([]);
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
