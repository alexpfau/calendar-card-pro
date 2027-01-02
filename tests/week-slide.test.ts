/**
 * The week over a single day sliding to another (backlog item 1138): under a finger on it, along with a day
 * that goes over its edge, and with one that comes in by itself.
 */
import { describe, expect, it, vi } from 'vitest';

import { shiftOf } from './helpers/motions';
import {
  DONE,
  FRAME,
  Finger,
  type Mounted,
  ONE,
  SLOP,
  drag,
  heldBack,
  name,
  seen,
  slid,
  slidCards,
  touch,
} from './helpers/slid-card';
import { WIDTH, openIn as open, pull, rootOf, weekRow as row } from './helpers/week-finger';
import type { GridTrack } from '../src/rendering/grid-track';

slidCards();

/** A Tuesday, June 16, 2026, in a week from Sunday, June 14. */
const pages = (card: Mounted) => [...row(card).querySelectorAll<HTMLElement>('.week-page')];
const numbers = (of: Element) =>
  [...of.querySelectorAll(':scope > .week-day .day-n')].map((each) => Number(each.textContent));
const isSliding = (card: Mounted) => row(card).hasAttribute('data-slides');
/** The weeks in view by their first dates, and how far each is from its place at rest, in widths of a week. */
const inView = (card: Mounted): Array<readonly [first: number, at: number]> => {
  const sign = card.card.style.direction === 'rtl' ? -1 : 1;
  return pages(card)
    .map((page) => {
      const from = Number.parseFloat(page.style.insetInlineStart) / 100;
      return [numbers(page)[0], from + (sign * shiftOf(page)) / WIDTH] as const;
    })
    .filter(([, at]) => Math.abs(at) < 0.999)
    .map(([first, at]) => [first, Math.round(at * 100) / 100] as const);
};
const press = async (card: Mounted, which: 'Next' | 'Previous', ms = DONE) => {
  rootOf(card)
    .querySelector<HTMLElement>(`.date-navigation-segment[aria-label="${which}"]`)!
    .click();
  await card.settle(ms);
};
const to = async (card: Mounted, day: string) => {
  card.card._pages.goToPickedDate(day);
  await card.settle(DONE);
};

describe('a finger on the week', () => {
  it('has the next one come in right behind it, while the day stands', async () => {
    const card = await slid(ONE);
    expect(pages(card)).toEqual([]);
    const lift = await pull(card, 0.3, { lifts: false });
    expect(inView(card)).toEqual([
      [14, -0.3],
      [21, 0.7],
    ]);
    expect(seen(card)).toEqual([name(0)]);
    lift();
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-06-23', [name(7)]]);
    expect([pages(card), isSliding(card)]).toEqual([[], false]);
  });

  it('draws nothing but the weeks for it, and those only while it is on them', async () => {
    const card = await slid(ONE);
    const draws = vi.spyOn(card.card._gridRun, 'draw');
    touch(row(card), 'touchstart', [200, 20]);
    expect(pages(card).map((page) => numbers(page)[0])).toEqual([7, 14, 21]);
    // Still under the row's own dates, which a tap is for.
    expect(isSliding(card)).toBe(false);
    touch(row(card), 'touchend', [200, 20]);
    await card.settle(FRAME);
    expect([pages(card), draws.mock.calls]).toEqual([[], []]);
  });

  /** The day marked in each week drawn, by the week's first date. */
  const marks = (card: Mounted) =>
    Object.fromEntries(
      pages(card).map((page) => [
        numbers(page)[0],
        Number(page.querySelector('[data-open] .day-n')?.textContent ?? 0),
      ]),
    );
  /** What is written into the weeks drawn now, as something is done. */
  const writes = (card: Mounted, does: () => void) => {
    const changes = new MutationObserver(() => undefined);
    const all = { attributes: true, childList: true, subtree: true, characterData: true };
    // But for the weeks themselves, which their slide moves.
    for (const date of pages(card).flatMap((page) => [...page.children]))
      changes.observe(date, all);
    does();
    return changes.takeRecords().map(({ type, attributeName }) => attributeName ?? type);
  };

  it('has each week bring the day it would open, so that the lift draws nothing', async () => {
    const card = await slid(ONE);
    const lift = await pull(card, 0.3, { lifts: false });
    expect(marks(card)).toEqual({ 7: 9, 14: 16, 21: 23 });
    const drawn = pages(card);
    expect(writes(card, lift)).toEqual([]);
    expect(pages(card)).toEqual(expect.arrayContaining(drawn.slice(1)));
    await card.settle(DONE);
    // A day that takes the week along may open any day of the next.
    await to(card, '2026-06-20');
    await drag(card, 60, false);
    expect(marks(card)).toEqual({ 7: 0, 14: 20, 21: 0 });
  });

  it.each([
    ['a week and an arrow', '2026-06-16', true, '2026-06-17', 17],
    ['an arrow over its edge', '2026-06-20', false, '2026-06-14', 14],
  ])('has it from the day asked for last, after %s', async (_, from, isTurned, day, marked) => {
    for (const frames of [3, 8]) {
      const card = await slid(ONE);
      await to(card, from);
      if (isTurned) {
        await pull(card, 0.4);
        await card.settle(6 * FRAME);
      }
      await press(card, 'Next', frames * FRAME);
      const lift = await pull(card, -0.4, { frames: 3, lifts: false });
      expect(marks(card)[14]).toBe(marked);
      expect(writes(card, lift)).toEqual([]);
      await card.settle(DONE);
      expect([open(card), pages(card)]).toEqual([day, []]);
      card.card.remove();
    }
  });

  it('fades one week out as the other comes in', async () => {
    const card = await slid(ONE);
    await pull(card, 0.3, { lifts: false });
    const shows = pages(card).map(({ style }) => Number(Number(style.opacity).toFixed(2)));
    expect(shows).toEqual([0, 0.7, 0.3]);
  });

  it('brings the same weekday of the next week in right after the day, and none between them', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    const days = new Set<string>();
    for (let frame = 0; frame < 40; frame += 1) {
      await card.settle(FRAME);
      // One that is half out of view to the side as well.
      for (const day of seen(card, 250)) days.add(day);
    }
    expect([...days]).toEqual([name(0), name(7)]);
    // Once at rest the days beside it are those before and after it.
    await card.settle(DONE);
    await drag(card, 200);
    expect(open(card)).toBe('2026-06-24');
    await drag(card, -200);
    await drag(card, -200);
    expect([open(card), seen(card)]).toEqual(['2026-06-22', [name(6)]]);
  });

  it('draws the day only once the week is on its way, whatever draws the card meanwhile', async () => {
    const card = await slid(ONE);
    const days = () => rootOf(card).querySelector('.content-container')!.textContent;
    await pull(card, 0.4);
    card.card.requestUpdate();
    await card.card.updateComplete;
    expect(days()).not.toContain(name(7));
    await card.settle(4 * FRAME);
    expect(days()).toContain(name(7));
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-06-23', [name(7)]]);
  });

  it('leaves it where it was for a short pull that stands, and for one that turns back', async () => {
    const card = await slid(ONE);
    const lift = await pull(card, 0.1, { lifts: false });
    await card.settle(200);
    lift();
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-16', [name(0)], []]);
  });

  it('goes on by one for each swipe, however soon the next one comes', async () => {
    const card = await slid(ONE);
    for (const by of [0.4, 0.4, 0.4]) {
      await pull(card, by);
      await card.settle(4 * FRAME);
    }
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-07-07', [name(21)]]);
    await pull(card, 0.4);
    await card.settle(6 * FRAME);
    await pull(card, -0.4);
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-07-07', [name(21)]]);
  });

  it('goes on by one where the days it left were there before a busy page heard of it', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(200);
    await pull(card, 0.4);
    // The days of the first are still on their way by what the page knows, and there by the clock.
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + 300);
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-06-30', [name(14)]]);
  });

  it('follows from right to left as well', async () => {
    const card = await slid(ONE);
    card.card.style.direction = 'rtl';
    card.card.requestUpdate();
    await card.settle(DONE);
    const lift = await pull(card, 0.3, { lifts: false });
    expect(inView(card)).toEqual([
      [14, -0.3],
      [21, 0.7],
    ]);
    lift();
    await card.settle(DONE);
    expect(open(card)).toBe('2026-06-23');
  });

  it('turns an opened day, which is that one then', async () => {
    const card = await slid({ view: 'month' });
    card.card._day.openDay(new Date(2026, 5, 16));
    await card.settle(DONE);
    await pull(card, 0.4);
    await card.settle(DONE);
    expect([open(card), card.card._day.dayAsked.getDate(), seen(card)]).toEqual([
      '2026-06-23',
      23,
      [name(7)],
    ]);
  });

  it('opens no date by the click of a swipe, and the one under a tap', async () => {
    const card = await slid(ONE);
    const date = (nth: number) =>
      row(card).querySelectorAll<HTMLElement>(':scope > .week-day')[nth];
    const click = (nth: number) =>
      date(nth).dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      );
    await pull(card, 0.4);
    click(5);
    await card.settle(DONE);
    expect(open(card)).toBe('2026-06-23');
    // One of a mouse's own right after it is none of the finger's.
    await pull(card, -0.4);
    await card.settle(600);
    date(5).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    click(5);
    await card.settle(DONE);
    expect(open(card)).toBe('2026-06-19');
    touch(row(card), 'touchstart', [200, 20]);
    touch(row(card), 'touchend', [200, 20]);
    click(3);
    await card.settle(DONE);
    expect(open(card)).toBe('2026-06-17');
  });

  it('keeps focus and the tab stop on the weekday they are on', async () => {
    const card = await slid(ONE);
    const date = (nth: number) =>
      row(card).querySelectorAll<HTMLElement>(':scope > .week-day')[nth];
    date(2).focus();
    date(2).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await card.settle();
    await pull(card, 0.4);
    await card.settle(DONE);
    expect(rootOf(card).activeElement).toBe(date(3));
    expect([date(3).dataset.day, date(3).tabIndex, date(2).tabIndex]).toEqual([
      '2026-06-24',
      0,
      -1,
    ]);
  });

  it('ends where the week starts on another day meanwhile', async () => {
    const card = await slid(ONE);
    await pull(card, -0.7, { lifts: false });
    card.card.hass = {
      ...card.card.hass,
      locale: { ...card.card.hass.locale, first_weekday: 'monday' },
    };
    await card.settle(DONE);
    expect([numbers(row(card))[0], pages(card), isSliding(card)]).toEqual([15, [], false]);
  });

  it('is at the next one at once for less motion', async () => {
    const card = await slid(ONE);
    const media = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes('reduce') ? ({ matches: true } as MediaQueryList) : media(query),
    );
    await pull(card, 0.4);
    expect(pages(card).every((page) => shiftOf(page) === 0)).toBe(true);
    await card.settle(DONE);
    expect([open(card), pages(card)]).toEqual(['2026-06-23', []]);
  });

  it('asks for the weeks beside it only then, and waits for neither', async () => {
    // One whose own load is of a day.
    const card = await slid({ ...ONE, toolbar: { show: true, view_switcher: false } });
    const { hass } = card.card;
    const load = vi.spyOn(hass, 'callApi');
    const spans = () =>
      load.mock.calls.map(([, path]) => {
        const asked = new URLSearchParams(String(path).split('?')[1]);
        const [from, to] = ['start', 'end'].map((end) => new Date(asked.get(end)!));
        return [from.getDate(), Math.round((+to - +from) / 86400000)];
      });
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(spans()).toEqual([]);
    const waits = heldBack(card);
    const lift = await pull(card, 0.4, { lifts: false });
    expect(spans()).toEqual([]);
    lift();
    await card.settle(DONE);
    expect([open(card), isSliding(card)]).toEqual(['2026-06-23', false]);
    await waits.end();
    // From June 7, for three weeks.
    expect(spans()).toContainEqual([7, 21]);
    expect([open(card), seen(card)]).toEqual(['2026-06-23', [name(7)]]);
  });
});

describe('a wheel on the week', () => {
  const wheel = (card: Mounted, deltaX: number) =>
    row(card).dispatchEvent(new WheelEvent('wheel', { deltaX, bubbles: true, cancelable: true }));

  it('has it along by as much from its first notch on, and turns it once it stands', async () => {
    const card = await slid(ONE);
    wheel(card, 30);
    expect(inView(card)).toEqual([
      [14, -0.3],
      [21, 0.7],
    ]);
    wheel(card, 20);
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-23', [name(7)], []]);
  });

  it('ends with the card that leaves the page', async () => {
    const card = await slid(ONE);
    wheel(card, 50);
    card.card.remove();
    await card.settle(DONE);
    expect(card.card._pages.pageRequested).toBeNull();
    expect(card.card._weekSlide.moves).toBe(false);
  });
});

describe('a day that goes over the week’s edge', () => {
  it('has the week along, under a finger and at rest', async () => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    const finger = await drag(card, 90, false);
    expect(inView(card)).toEqual([
      [14, -0.3],
      [21, 0.7],
    ]);
    finger.lifts();
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-21', [name(5)], []]);
  });

  it('leaves it standing within a week', async () => {
    const card = await slid(ONE);
    await drag(card, 90, false);
    expect([pages(card), isSliding(card)]).toEqual([[], false]);
  });

  it('has it along for an arrow', async () => {
    const card = await slid(ONE);
    await to(card, '2026-06-21');
    await press(card, 'Previous', 6 * FRAME);
    expect(inView(card).map(([first]) => first)).toEqual([14, 21]);
    await card.settle(DONE);
    expect([open(card), pages(card)]).toEqual(['2026-06-20', []]);
  });
});

describe('the day while the next week is pulled already', () => {
  const drawn = (card: Mounted) => rootOf(card).querySelector('.content-container')!.textContent!;
  const gridTrack = ({ card }: Mounted) =>
    (card._gridRun as unknown as { _track: GridTrack })._track;

  /** Where the days are seen, which a finger on them may be ahead of. */
  const seenAt = (card: Mounted): number => {
    const track = gridTrack(card) as unknown as { _base: number; _shift: number; _step: number };
    return track._base + track._shift / track._step;
  };

  it('waits for the finger and goes to the last one alone', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(FRAME);
    const lift = await pull(card, 0.4, { frames: 14, lifts: false });
    expect(drawn(card)).not.toContain(name(7));
    lift();
    await card.settle(6 * FRAME);
    // Right after the one in view, without the week between them.
    expect(drawn(card)).toContain(name(14));
    expect(drawn(card)).not.toContain(name(7));
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-30', [name(14)], []]);
  });

  describe('pulled the other way', () => {
    const stepOf = ({ card }: Mounted) => (card._gridRun as unknown as { _step: number })._step;
    /** A card whose day is so far on its way to the one a week on, or back. */
    const onItsWay = async (part: number, { by = 0.4, isRtl = false } = {}) => {
      const card = await slid(ONE);
      if (isRtl) card.card.style.direction = 'rtl';
      card.card.requestUpdate();
      await card.settle(DONE);
      await pull(card, by);
      while (Math.abs(gridTrack(card).at) < part) await card.settle(2);
      return card;
    };

    // By the picture the finger came down on, which is a moment behind.
    it.each([
      ['on', 0.4, 0.3, '2026-06-16', 0],
      ['on', 0.4, 0.8, '2026-06-16', 0],
      ['on', 0.4, 0.985, '2026-06-22', 6],
      ['back', -0.4, 0.3, '2026-06-16', 0],
      ['back', -0.4, 0.8, '2026-06-16', 0],
      ['back', -0.4, 0.985, '2026-06-10', -6],
    ])(
      'after a week %s (%f) goes to the day in view at %f of its way, or its neighbor',
      async (_, by, part, day, nth) => {
        const card = await onItsWay(part, { by });
        const finger = new Finger(card);
        await finger.goes(-Math.sign(by) * 0.6 * stepOf(card), 6);
        finger.lifts();
        await card.settle(DONE);
        expect([open(card), seen(card), pages(card)]).toEqual([day, [name(nth)], []]);
      },
    );

    it.each([
      [0.56, 1, false],
      [0.56, 1, true],
      [0.56, 12, false],
      [0.985, 12, false],
    ])(
      'at %f follows at once, over %i frames, and changes no day in view (right to left: %s)',
      async (part, frames, isRtl) => {
        const card = await onItsWay(part, { isRtl });
        const finger = new Finger(card);
        /** How much of the old day was in view as its place came to hold another. */
        let changed = 0;
        const looks = (): void => {
          if (changed === 0 && !drawn(card).includes(name(0))) changed = 1 - seenAt(card);
        };
        for (let frame = 0; frame < frames; frame += 1) {
          await finger.goes(-0.05 * stepOf(card), 1);
          looks();
          // From where they were going, as far as the finger went: with what told its way, as they moved.
          expect(gridTrack(card).at).toBeCloseTo(1 - 0.05 * (frame + 1) - SLOP / stepOf(card), 2);
        }
        finger.lifts();
        for (let ms = 0; ms < 400; ms += 8) {
          await card.settle(8);
          looks();
        }
        await card.settle(DONE);
        const isLate = part > 0.9;
        expect(changed).toBeLessThan(isLate ? 0.1 : 0.001);
        expect(open(card)).toBe(isLate ? '2026-06-22' : '2026-06-16');
      },
    );

    it('goes by what was in view as the finger came down, however late it is heard of', async () => {
      const card = await onItsWay(0.5);
      const down = performance.now();
      while (gridTrack(card).at < 0.985) await card.settle(2);
      const isLate = (ev: Event): void => {
        Object.defineProperty(ev, 'timeStamp', { value: down });
      };
      rootOf(card).addEventListener('touchstart', isLate, { capture: true, once: true });
      const finger = new Finger(card);
      await finger.goes(-0.6 * stepOf(card), 6);
      finger.lifts();
      await card.settle(DONE);
      expect([open(card), seen(card)]).toEqual(['2026-06-16', [name(0)]]);
    });

    it.each([
      [1.5, '2026-06-23', 7],
      [1.985, '2026-06-29', 13],
    ])('goes by the day the second of two weeks leaves, at %f', async (part, day, nth) => {
      const card = await onItsWay(0.5);
      await pull(card, 0.4, { frames: 2 });
      while (gridTrack(card).at < part) await card.settle(2);
      const finger = new Finger(card);
      await finger.goes(-0.6 * stepOf(card), 6);
      finger.lifts();
      await card.settle(DONE);
      expect([open(card), seen(card)]).toEqual([day, [name(nth)]]);
    });

    it.each([
      ['on again at once', 1, 1, '2026-06-23', 7],
      ['on again once they are there', 1, 20, '2026-06-17', 1],
      ['back once more', -1, 1, '2026-06-15', -1],
    ])('goes %s', async (_, way, frames, day, nth) => {
      const card = await onItsWay(0.5);
      for (const each of [-1, way]) {
        const finger = new Finger(card);
        await finger.goes(each * 0.4 * stepOf(card), 2);
        finger.lifts();
        await card.settle(frames * FRAME);
      }
      await card.settle(DONE);
      expect([open(card), seen(card)]).toEqual([day, [name(nth)]]);
    });
  });

  it.each([
    ['a week turned', (card: Mounted) => pull(card, 0.4), '2026-06-22'],
    [
      'a date picked',
      (card: Mounted) => card.card._pages.goToPickedDate('2026-07-16'),
      '2026-07-15',
    ],
  ])('follows a finger that comes as soon as they are there after %s', async (_, turn, day) => {
    const card = await slid(ONE);
    const run = card.card._gridRun as unknown as { _there: readonly number[]; _step: number };
    await turn(card);
    // Before the days beside it are drawn, which wait for it to be on the screen.
    while (open(card) === '2026-06-16' || run._there[1] - run._there[0] > 1) await card.settle(1);
    const { at } = gridTrack(card);
    const finger = new Finger(card);
    await finger.goes(-0.6 * run._step, 6);
    expect(gridTrack(card).at - at).toBeLessThan(-0.45);
    finger.lifts();
    await card.settle(DONE);
    expect(open(card)).toBe(day);
  });

  it.each([
    [0.5, '2026-06-16'],
    [0.985, '2026-06-22'],
  ])('goes by the same for a wheel, at %f', async (part, day) => {
    const card = await slid(ONE);
    const { _step: step } = card.card._gridRun as unknown as { _step: number };
    await pull(card, 0.4);
    while (gridTrack(card).at < part) await card.settle(2);
    for (let notch = 0; notch < 4; notch += 1) {
      const init = { deltaX: -0.2 * step, bubbles: true, cancelable: true };
      card.area().dispatchEvent(new WheelEvent('wheel', init));
      await card.settle(FRAME);
    }
    await card.settle(DONE);
    expect(open(card)).toBe(day);
  });

  it.each([
    [[1, 1], '2026-06-25', 9],
    [[1, -1], '2026-06-23', 7],
    [[1, 1, -1], '2026-06-24', 8],
    [[-1, -1], '2026-06-15', -1],
  ])('takes each of %j days before the new one sets off', async (ways, day, nth) => {
    const card = await slid(ONE);
    const { _step: step } = card.card._gridRun as unknown as { _step: number };
    await pull(card, 0.4);
    for (const way of ways) {
      const finger = new Finger(card);
      await finger.goes(way * 0.4 * step, 1);
      finger.lifts();
    }
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual([day, [name(nth)]]);
  });

  it('gives its place to the next one until it sets off, drawn or not', async () => {
    const card = await slid(ONE);
    const run = card.card._gridRun as unknown as { _holds: boolean; _due: number | null };
    await pull(card, 0.4);
    while (run._holds || !drawn(card).includes(name(7))) await card.settle(1);
    expect([run._due, gridTrack(card).glides]).toEqual([1, false]);
    await pull(card, 0.4, { frames: 1 });
    expect(run._due).toBe(1);
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-30', [name(14)], []]);
  });

  it('waits for a finger that pulls, however long nothing is heard of it', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(FRAME);
    const lift = await pull(card, 0.3, { frames: 2, lifts: false });
    await card.settle(400);
    expect(drawn(card)).not.toContain(name(7));
    lift();
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-06-30', [name(14)]]);
  });

  it('is drawn under a finger that only rests on the week', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(FRAME);
    touch(row(card), 'touchstart', [200, 20]);
    await card.settle(300);
    expect(drawn(card)).toContain(name(7));
    touch(row(card), 'touchend', [200, 20]);
    await card.settle(DONE);
    expect([open(card), seen(card)]).toEqual(['2026-06-23', [name(7)]]);
  });

  it('stays where the week is turned straight back', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(FRAME);
    await pull(card, -0.4, { frames: 3 });
    for (let frame = 0; frame < 30; frame += 1) {
      await card.settle(FRAME);
      expect(gridTrack(card).glides).toBe(false);
    }
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-16', [name(0)], []]);
    await press(card, 'Previous');
    expect(seen(card)).toEqual([name(-1)]);
  });
});

describe('what is asked for while a week slides', () => {
  describe.each([2, 8, 14])('%i frames on', (frames) => {
    it.each([
      ['the next day', async (card: Mounted) => press(card, 'Next'), '2026-06-24', 8],
      ['the day before', async (card: Mounted) => press(card, 'Previous'), '2026-06-22', 6],
      [
        'where the card opens',
        async ({ card }: Mounted) => card._pages.turnHome(),
        '2026-06-16',
        0,
      ],
      ['a date by name', async (card: Mounted) => to(card, '2026-06-17'), '2026-06-17', 1],
    ])('is %s in the end', async (_, ask, day, nth) => {
      const card = await slid(ONE);
      await pull(card, 0.4);
      await card.settle(frames * FRAME);
      await ask(card);
      await card.settle(DONE);
      expect([open(card), seen(card), pages(card)]).toEqual([day, [name(nth)], []]);
    });
  });
});

describe('a week turned after another day was asked for', () => {
  const STILL = { time_grid: { ...ONE.time_grid, scroll: 'off' } };
  const next = async (card: Mounted) => press(card, 'Next', 2 * FRAME);
  const named = async ({ card, settle }: Mounted) => {
    card._pages.goToPickedDate('2026-06-17');
    await settle(2 * FRAME);
  };

  describe.each([1, 6, 12])('%i frames on', (frames) => {
    it.each([
      ['an arrow, back', ONE, next, -0.4, '2026-06-17', 1],
      ['an arrow, on', ONE, next, 0.4, '2026-07-01', 15],
      ['an arrow, back, on days that don’t slide', STILL, next, -0.4, '2026-06-17', 1],
      ['an arrow, on, on days that don’t slide', STILL, next, 0.4, '2026-07-01', 15],
      ['a date by name', ONE, named, 0.4, '2026-06-24', 8],
    ])('goes on from it: %s', async (_, more, ask, by, day, nth) => {
      const card = await slid(more);
      await pull(card, 0.4);
      await card.settle(frames * FRAME);
      await ask(card);
      await pull(card, by, { frames: 3 });
      await card.settle(DONE);
      expect([open(card), seen(card), pages(card)]).toEqual([day, [name(nth)], []]);
    });
  });
});

describe('another hand, or none, while it is on its way', () => {
  const wheel = (on: HTMLElement, deltaX: number) =>
    on.dispatchEvent(new WheelEvent('wheel', { deltaX, bubbles: true, cancelable: true }));

  it.each([
    [60, '2026-06-28', 12],
    [5, '2026-06-21', 5],
  ])('goes by the week an arrow led to where a wheel of %i px joins it', async (by, day, nth) => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    await press(card, 'Next', 4 * FRAME);
    wheel(row(card), by);
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual([day, [name(nth)], []]);
  });

  it.each([
    ['on', 0.6, '2026-06-24', 8],
    ['back', -0.6, '2026-06-16', 0],
    ['nowhere', 0.1, '2026-06-23', 7],
  ])('goes %s from the week turned to, whose day has yet to set off', async (_, by, day, nth) => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    const finger = new Finger(card);
    await finger.goes(by * (card.card._gridRun as unknown as { _step: number })._step);
    await card.settle(200);
    // The week is there by then, and the day it was turned from does not take it back.
    expect(inView(card)[0]?.[0] ?? numbers(row(card))[0]).toBe(21);
    finger.lifts();
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual([day, [name(nth)], []]);
  });

  /** A page so busy that the clock is so much further on before anything else is heard of. */
  const busy = (ms: number) => {
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + ms);
  };

  const turns = ({ card }: Mounted, date: number, by = 1) =>
    (card._gridRun as unknown as { turnWeeks(day: Date, by: number): boolean }).turnWeeks(
      new Date(2026, 5, date),
      by,
    );

  it('hands a finger the weeks as they are where they had only just arrived', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(6 * FRAME);
    busy(300);
    const were = pages(card);
    touch(row(card), 'touchstart', [200, 20]);
    expect([pages(card), isSliding(card)]).toEqual([were, true]);
    touch(row(card), 'touchend', [200, 20]);
    await card.settle(DONE);
    expect([open(card), pages(card), isSliding(card)]).toEqual(['2026-06-23', [], false]);
  });

  it('slides back over an arrow’s slide that was over before a busy page heard of it', async () => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    await press(card, 'Next', 160);
    busy(200);
    await press(card, 'Previous', 4 * FRAME);
    expect(isSliding(card) && inView(card).length).toBe(2);
    await card.settle(DONE);
    expect([open(card), pages(card), isSliding(card)]).toEqual(['2026-06-20', [], false]);
  });

  it.each([
    ['a finger on the day', 'day'],
    ['a wheel on the week', 'week'],
  ])('has weeks to show as %s takes one whose slide was over by then', async (_, what) => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    await press(card, 'Next', 160);
    busy(200);
    if (what === 'week') wheel(row(card), -20);
    const finger = what === 'day' ? new Finger(card) : null;
    await finger?.goes(60, 2);
    expect([isSliding(card), pages(card).length > 0]).toEqual([true, true]);
    finger?.lifts();
    await card.settle(DONE);
    expect([isSliding(card), pages(card)]).toEqual([false, []]);
  });

  it.each([
    ['one week comes after the other', false],
    ['the week is turned straight back', true],
  ])('keeps the day a late picture still shows as %s', async (_, isBack) => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    // By the clock its day is there by then, and for four frames more a picture 100 ms late has it on its way.
    await card.settle(340);
    busy(100);
    turns(card, 30);
    if (isBack) turns(card, 23, -1);
    await card.settle(4 * FRAME);
    const dates = [...rootOf(card).querySelectorAll('.grid-day-body .event-title')].map((each) =>
      each.textContent!.trim(),
    );
    expect(dates).toContain(name(0));
    expect(dates).not.toContain(name(6));
  });

  it('lets a finger go no farther than what is drawn after two weeks turned at once', async () => {
    const card = await slid(ONE);
    turns(card, 23);
    turns(card, 30);
    expect((card.card._gridRun as unknown as { _reach: unknown })._reach).toEqual([0, 0]);
    await card.settle(DONE);
    expect([open(card), seen(card), pages(card)]).toEqual(['2026-06-30', [name(14)], []]);
  });

  it('lets go of the week as the day under it is put elsewhere', async () => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    wheel(card.area(), 90);
    expect(isSliding(card)).toBe(true);
    await to(card, '2026-06-17');
    expect([open(card), pages(card), isSliding(card)]).toEqual(['2026-06-17', [], false]);
  });

  it('ends on a card that is hidden', async () => {
    const card = await slid(ONE);
    await to(card, '2026-06-20');
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(0);
    await press(card, 'Next');
    expect([open(card), pages(card), isSliding(card)]).toEqual(['2026-06-21', [], false]);
  });

  it('shows the days before the one it leaves to a finger that pulls it back', async () => {
    const card = await slid(ONE);
    await pull(card, 0.4);
    await card.settle(8 * FRAME);
    // Past the day the week was turned from, which is still to be seen.
    await drag(card, -560, false);
    expect([seen(card), seen(card, 250)]).toEqual([[name(0)], [name(-1)]]);
  });
});

describe('a card whose days don’t slide', () => {
  const STILL = { time_grid: { ...ONE.time_grid, scroll: 'off' } };

  it('has the week slide under a finger, and the day come in as a page does', async () => {
    const card = await slid(STILL);
    expect(card.card._gridRun.slides).toBe(false);
    const arrives = vi.spyOn(card.card._swipe, '_play');
    const lift = await pull(card, 0.3, { lifts: false });
    expect(inView(card)).toEqual([
      [14, -0.3],
      [21, 0.7],
    ]);
    lift();
    await card.settle(DONE);
    expect(arrives.mock.calls.map(([parts]) => parts)).toEqual([[card.area()]]);
    expect([open(card), pages(card)]).toEqual(['2026-06-23', []]);
  });

  it('keeps the week it came to in view until a day that is slow to load is there', async () => {
    const card = await slid({ ...STILL, toolbar: { show: true, view_switcher: false } });
    const waits = heldBack(card);
    await pull(card, 0.4);
    await card.settle(DONE);
    expect(inView(card)[0]?.[0] ?? numbers(row(card))[0]).toBe(21);
    expect(pages(card).filter(({ style }) => style.opacity === '0')).toEqual([]);
    await waits.end();
    expect([open(card), pages(card)]).toEqual(['2026-06-23', []]);
  });

  it('has the week come in with a day of another one', async () => {
    const card = await slid(STILL);
    await to(card, '2026-06-20');
    await press(card, 'Next', 4 * FRAME);
    expect(inView(card).map(([first]) => first)).toEqual([14, 21]);
    await card.settle(DONE);
    expect([open(card), pages(card)]).toEqual(['2026-06-21', []]);
  });
});
