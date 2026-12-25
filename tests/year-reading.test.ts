/**
 * Where a reader of the Planner is kept (`src/year/reading.ts`), with rows laid out as the browser
 * would: dates of 24 px that stay at the top, and twelve months under them.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FADE } from '../src/rendering/edge-fade';
import { yearMonths } from '../src/year/months';
import { Reading } from '../src/year/reading';

const DATES = 24;
const DECEMBER = new Date(2026, 11, 9, 10);

/** An events area that scrolls, and says so as a browser does. */
function layOut(room: number, month: number) {
  const area = document.createElement('div');
  area.innerHTML = `<div class="year-dates"></div>${'<div class="year-month"></div>'.repeat(12)}`;
  const size = { room, month };
  let top = 0;
  const limit = () => Math.max(0, DATES + 12 * size.month - size.room);
  Object.defineProperties(area, {
    clientHeight: { get: () => size.room },
    scrollTop: {
      get: () => (top = Math.min(top, limit())),
      set: (to: number) => (top = Math.max(0, Math.min(to, limit()))),
    },
  });
  Object.defineProperty(area.children[0], 'offsetHeight', { get: () => DATES });
  [...area.querySelectorAll('.year-month')].forEach((row, at) =>
    Object.defineProperties(row, {
      offsetTop: { get: () => DATES + at * size.month },
      offsetHeight: { get: () => size.month },
    }),
  );
  return { area, size };
}

/** The months wholly in sight between the dates and the fade. */
const inSight = ({ area, size }: ReturnType<typeof layOut>) =>
  Array.from({ length: 12 }, (_, at) => at).filter((at) => {
    const top = DATES + at * size.month - area.scrollTop;
    const isLast = at === 11;
    return top >= DATES - 1 && top + size.month <= size.room - (isLast ? 0 : FADE) + 1;
  });

/** Draws a year: the page says that it scrolled once the script is done. */
const place = (reading: Reading, { area }: ReturnType<typeof layOut>) => {
  reading.place(area, yearMonths('january', new Date()), DATES);
  area.dispatchEvent(new Event('scroll'));
};
const scroll = ({ area }: ReturnType<typeof layOut>, to: number) => {
  area.scrollTop = to;
  area.dispatchEvent(new Event('scroll'));
};

describe('the place a year is read at', () => {
  beforeEach(() => vi.useFakeTimers({ now: DECEMBER }));
  afterEach(() => vi.useRealTimers());

  it('is today’s month, found again at another height and after another layout', () => {
    const page = layOut(300, 76);
    const reading = new Reading();
    place(reading, page);
    expect(inSight(page)).toContain(11);
    for (const [room, month] of [
      [600, 76],
      [240, 76],
      [900, 66],
      [260, 76],
    ]) {
      Object.assign(page.size, { room, month });
      place(reading, page);
      expect(inSight(page), `${room}`).toContain(11);
    }
    // Month was drawn meanwhile, and left the area at its top.
    reading.forget();
    scroll(page, 0);
    place(reading, page);
    expect(inSight(page)).toContain(11);
  });

  it('goes on with today as a month or a year ends', () => {
    const page = layOut(300, 76);
    const reading = new Reading();
    vi.setSystemTime(new Date(2026, 5, 30, 23));
    place(reading, page);
    expect(inSight(page)).toContain(5);
    vi.setSystemTime(new Date(2026, 6, 1));
    place(reading, page);
    expect(inSight(page)).toContain(6);
    vi.setSystemTime(new Date(2027, 0, 1));
    place(reading, page);
    expect([inSight(page)[0], page.area.scrollTop]).toEqual([0, 0]);
  });

  it('stays where somebody scrolled it, whatever is drawn anew', () => {
    const page = layOut(300, 76);
    const reading = new Reading();
    place(reading, page);
    scroll(page, 2.5 * 76);
    expect(reading.day).toEqual(new Date(2026, 2, 1));
    // Drawn again for a state, at another size, on another day: the middle of March stays on top.
    place(reading, page);
    expect(page.area.scrollTop).toBe(190);
    Object.assign(page.size, { room: 400, month: 100 });
    place(reading, page);
    expect(page.area.scrollTop).toBe(250);
    vi.setSystemTime(new Date(2026, 10, 1));
    place(reading, page);
    expect(page.area.scrollTop).toBe(250);
    reading.bring();
    place(reading, page);
    expect(inSight(page)).toContain(10);
  });

  it('is the start of a month that is higher than the room', () => {
    const page = layOut(200, 608);
    const reading = new Reading();
    vi.setSystemTime(new Date(2026, 2, 9));
    place(reading, page);
    expect(page.area.scrollTop).toBe(2 * 608);
  });

  it('takes no scroll of the browser’s own for the reader’s', () => {
    const page = layOut(300, 76);
    const reading = new Reading();
    place(reading, page);
    // A higher card can't scroll as far, which moves it before it is drawn again.
    page.size.room = 700;
    page.area.dispatchEvent(new Event('scroll'));
    page.size.room = 300;
    reading.forget();
    place(reading, page);
    expect(inSight(page)).toContain(11);
  });

  it('is the month of a day picked, and today again where the reader scrolls back to it', () => {
    const page = layOut(300, 76);
    const reading = new Reading();
    reading.bring(new Date(2026, 7, 20));
    place(reading, page);
    expect(inSight(page)).toContain(7);
    expect(reading.day).toEqual(new Date(2026, 7, 20));
    reading.bring();
    place(reading, page);
    const { scrollTop } = page.area;
    scroll(page, 100);
    scroll(page, scrollTop);
    expect(reading.day).toEqual(DECEMBER);
  });
});
