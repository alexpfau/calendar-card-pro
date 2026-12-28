/** What a hand does to weeks and columns on their way somewhere (`rendering/month-track.ts`). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LANDING } from '../src/rendering/landing';
import { MonthTrack } from '../src/rendering/month-track';

let box: HTMLElement;
let weeks: HTMLElement;
/** How far what is drawn still is from where the box stands already. */
let left = 0;
let ended = 0;
let browsed: Array<readonly [number, boolean]> = [];
let track: MonthTrack;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      readonly m42 = left;
    },
  );
  box = document.body.appendChild(document.createElement('div'));
  weeks = box.appendChild(document.createElement('div'));
  weeks.className = 'month-track-weeks';
  weeks.style.transform = 'translateY(1px)';
  weeks.animate = () => {
    const slide = { playState: 'running', effect: { target: weeks }, cancel: () => (ended += 1) };
    return slide as unknown as Animation;
  };
  [left, ended, browsed] = [0, 0, []];
  track = new MonthTrack(
    () => box,
    () => 100,
    (at, rests) => browsed.push([at, rests]),
    () => undefined,
  );
  track.syncTrack(10);
  track.moveTo(12);
  expect(box.scrollTop).toBe(1200);
  // Seen 30 px on from where they were.
  left = 170;
});
afterEach(() => {
  track.leaveTrack();
  box.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const touch = (type: string) => {
  const ev = new Event(type, { bubbles: true });
  Object.assign(ev, { changedTouches: [{ identifier: 1, target: weeks }] });
  weeks.dispatchEvent(ev);
};

it('stand under a finger where they are seen, and go on to rest once it is lifted', async () => {
  touch('touchstart');
  expect([box.scrollTop, ended]).toEqual([1030, 1]);
  left = 0;
  box.dispatchEvent(new Event('scroll'));
  await vi.advanceTimersByTimeAsync(2000);
  expect(box.scrollTop).toBe(1030);
  expect(browsed.every(([, rests]) => !rests)).toBe(true);
  touch('touchend');
  await vi.advanceTimersByTimeAsync(LANDING.lift);
  expect(box.scrollTop).toBe(1100);
  expect(browsed[browsed.length - 1]).toEqual([11, true]);
});

it('go the way of a wheel that has scrolled them by the time it says so', async () => {
  box.scrollTop -= 60;
  box.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }));
  expect(box.scrollTop).toBe(970);
  left = 0;
  await vi.advanceTimersByTimeAsync(LANDING.quiet);
  expect(box.scrollTop).toBe(900);
});

it('are scrolled by a wheel from there', async () => {
  box.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }));
  expect(box.scrollTop).toBe(1030);
  left = 0;
  box.scrollTop -= 60;
  box.dispatchEvent(new Event('scroll'));
  await vi.advanceTimersByTimeAsync(LANDING.quiet);
  expect(box.scrollTop).toBe(900);
});
