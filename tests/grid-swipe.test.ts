/**
 * Where a swipe leaves Grid's days, and how soon (backlog item 1061): decided as the finger lifts, not after
 * whatever the browser carries the movement on by. A slow swipe over a long way used to run on for seconds
 * on an iPad and come to rest days later; a single Day went on by as many days as a fling reached.
 *
 * The browser's own momentum is played here as an iPad's: it goes on after the finger, dying down slowly,
 * until the box can't be scrolled for a moment, which ends it for good.
 */
import { describe, expect, it, vi } from 'vitest';

import { DONE, type Mounted, days, name, seen, slid, slidCards, touch } from './helpers/slid-card';
import { LANDING } from '../src/rendering/landing';
import { SWIPE, swipeMs, swipeTo } from '../src/rendering/swipe';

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

const FRAME = 16;

/**
 * A finger moves the days so many pixels over so many frames and lifts while still moving, and the browser
 * carries that on.
 *
 * @returns How long after the lift the days rest, in milliseconds
 */
async function swipe(card: Mounted, by: number, frames: number): Promise<number> {
  const area = card.area();
  touch(area, 'touchstart');
  for (let frame = 0; frame < frames; frame += 1) {
    area.scrollLeft += by / frames;
    await card.settle(FRAME);
  }
  touch(area, 'touchend');
  let speed = by / frames / FRAME;
  let isEnded = false;
  let rests = Infinity;
  for (let after = FRAME; after <= 4000; after += FRAME) {
    isEnded ||= area.style.overflow === 'hidden' || Math.abs(speed) < 0.01;
    if (!isEnded) {
      area.scrollLeft += speed * FRAME;
      speed *= 0.998 ** FRAME;
    }
    await card.settle(FRAME);
    if (rests === Infinity && card.card._gridRun.stands) rests = after;
  }
  await card.settle(DONE);
  return rests;
}

/** At most this long after the lift, with a frame to set off in and a frame to hear it ended. */
const SOON = LANDING.most + 3 * FRAME;

describe('several days', () => {
  it('go on by a day or two for a slow swipe over a long way, at once', async () => {
    const card = await slid();
    expect(await swipe(card, 140, 28)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(2));
    expect(await swipe(card, -140, 28)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(0));
  });

  it('go on by one more day for a quicker one', async () => {
    const card = await slid();
    expect(await swipe(card, 80, 6)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(2));
  });

  it('turn a page for a fast one, however short, and for one across half of them', async () => {
    const card = await slid();
    expect(await swipe(card, 60, 3)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(3));
    expect(await swipe(card, 160, 20)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(6));
    expect(await swipe(card, -250, 4)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual(days(3));
  });

  it('turn to where the week starts, as › does, on a card that opens on it', async () => {
    const card = await slid(
      {
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        days_to_show: 7,
        time_grid: { mode: 'days', days: { min_days_to_show: 7, min_days_fallback: 'cramp' } },
      },
      [],
    );
    const first = () => card.card._pages.pageShown;
    // From within a week, past the next day in view, to the next week's start.
    await swipe(card, (2 * 300) / 7, 20);
    expect(first()).toBe('2026-06-17');
    expect(await swipe(card, 80, 4)).toBeLessThanOrEqual(SOON);
    expect(first()).toBe('2026-06-22');
  });
});

describe('a single day', () => {
  const day = { time_grid: { mode: 'day', days: { min_days_to_show: 1 } } };

  it('goes on by one day for any swipe, however long or fast', async () => {
    const card = await slid(day);
    expect(seen(card)).toEqual([name(0)]);
    expect(await swipe(card, 280, 40)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(1)]);
    expect(await swipe(card, 290, 3)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(2)]);
    expect(await swipe(card, -200, 4)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(1)]);
  });

  it('stays for a finger that barely moved it and stood, and goes on for one that moved it more', async () => {
    const card = await slid(day);
    const area = card.area();
    for (const [by, to] of [
      [30, 0],
      [80, 1],
    ]) {
      touch(area, 'touchstart');
      area.scrollLeft += by;
      await card.settle(200);
      touch(area, 'touchend');
      await card.settle(DONE);
      expect(seen(card)).toEqual([name(to)]);
    }
  });
});

describe('the decision', () => {
  const page = (from: number, direction: -1 | 1) => from + 5 * direction;
  const swipe = { from: 10, step: 100, count: 5, way: 1 } as const;

  it('leans the way a finger went where it stood as it lifted', () => {
    expect(swipeTo({ ...swipe, at: 10.3, speed: 0 }, page)).toBe(11);
    expect(swipeTo({ ...swipe, at: 10.2, speed: 0 }, page)).toBe(10);
  });

  it('goes past where a short swipe left them, and a page on for a fast or long one', () => {
    expect(swipeTo({ ...swipe, at: 10.4, speed: SWIPE.still }, page)).toBe(11);
    expect(swipeTo({ ...swipe, at: 10.4, speed: SWIPE.further }, page)).toBe(12);
    expect(swipeTo({ ...swipe, at: 13.9, speed: SWIPE.further }, page)).toBe(15);
    expect(swipeTo({ ...swipe, at: 10.1, speed: SWIPE.page }, page)).toBe(15);
    expect(swipeTo({ ...swipe, at: 12.5, speed: SWIPE.still }, page)).toBe(15);
    expect(swipeTo({ ...swipe, at: 9.6, speed: -SWIPE.further }, page)).toBe(8);
  });

  it('takes a single day one on or back, or leaves it', () => {
    const one = { ...swipe, count: 1, step: 300 };
    expect(swipeTo({ ...one, at: 12.4, speed: 2 }, page)).toBe(11);
    expect(swipeTo({ ...one, at: 10.1, speed: 0 }, page)).toBe(10);
    expect(swipeTo({ ...one, at: 10.2, speed: 0 }, page)).toBe(11);
    expect(swipeTo({ ...one, at: 10.5, speed: -SWIPE.still }, page)).toBe(10);
    expect(swipeTo({ ...one, at: 10, speed: -SWIPE.still }, page)).toBe(9);
  });

  it('slides for a moment, a little longer the farther', () => {
    expect(swipeMs(0)).toBe(SWIPE.base);
    expect(swipeMs(1)).toBe(260);
    expect(swipeMs(7)).toBeLessThanOrEqual(LANDING.most);
    expect(swipeMs(400)).toBe(LANDING.most);
  });
});
