/**
 * How fast a finger went (`rendering/finger-pace.ts`), where the page heard all of it and where it was too
 * busy to: a silence is a finger that stood only where the page drew meanwhile.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FingerPace, type FingerPoint, pointsOf, timeOf } from '../src/rendering/finger-pace';
import { LANDING } from '../src/rendering/landing';

const FRAME = 16;
const now = () => performance.now();

let frames: FrameRequestCallback[] = [];
let isBusy = false;

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  isBusy = false;
  vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) => frames.push(then));
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Lets time go by, in which the page draws every frame unless it is busy. */
const pass = (ms: number): void => {
  for (let left = ms; left > 0; left -= FRAME) {
    vi.advanceTimersByTime(Math.min(FRAME, left));
    if (!isBusy) for (const then of frames.splice(0)) then(now());
  }
};

/** A finger that came down at 300, and goes to the left. */
const down = () => {
  const pace = new FingerPace({ time: now(), x: 300 });
  const goes = (x: number, between?: FingerPoint[]) => pace.goes({ time: now(), x }, between);
  return { pace, goes, speed: () => -pace.speed(now()) };
};

describe('on a page that draws', () => {
  it.each([12, 40, 47, 48, 49, 60, 90])(
    'a finger that stood and then went %i px in a frame was that fast',
    (px) => {
      const { goes, speed } = down();
      pass(500);
      expect(goes(300 - px)).toBe(0);
      expect(speed()).toBeCloseTo(px / FRAME, 1);
    },
  );

  it('is told by its flick, not by how long it stood before', () => {
    const { goes, speed } = down();
    pass(500);
    for (const x of [280, 260, 240]) {
      goes(x);
      pass(FRAME);
    }
    expect(speed()).toBeGreaterThan(1);
  });

  it('has none where it stood before it lifted', () => {
    const { goes, speed } = down();
    for (const x of [270, 240]) {
      pass(FRAME);
      goes(x);
    }
    expect(speed()).toBeGreaterThan(1);
    pass(LANDING.look);
    expect(speed()).toBeCloseTo(0);
  });
});

describe('on a page too busy to hear of it', () => {
  // On either side of what a finger may go in a frame, as nothing is told by that.
  it.each([
    [40, 200],
    [47, 200],
    [49, 200],
    [150, 100],
    [300, 200],
  ])('%i px after %i ms of silence were gone all along', (px, ms) => {
    const { goes, speed } = down();
    isBusy = true;
    pass(ms);
    // Which is how long it was held up.
    expect(goes(300 - px)).toBeCloseTo(ms, 0);
    expect(speed()).toBeCloseTo(px / ms, 2);
  });

  it('goes by what the browser kept of the way: a slow drag, and a flick after it stood', () => {
    const drag = down();
    isBusy = true;
    const began = now();
    pass(200);
    const way = (from: number, step: number, px: number) =>
      Array.from({ length: (200 - from) / step }, (_, at) => ({
        time: began + from + at * step,
        x: 300 - px * (at + 1),
      }));
    drag.goes(256, way(0, 20, 4));
    expect(drag.speed()).toBeCloseTo(0.2, 1);

    const flick = new FingerPace({ time: began, x: 300 });
    flick.goes({ time: now(), x: 240 }, way(152, FRAME, 20));
    expect(-flick.speed(now())).toBeGreaterThan(0.9);
  });

  it('goes by when the finger was there, where all of it is heard at once', () => {
    const { pace, speed } = down();
    isBusy = true;
    const began = now();
    pass(160);
    // Ten moves in a row, of a finger that went 2 px a frame.
    for (let at = 1; at <= 10; at += 1) pace.goes({ time: began + at * FRAME, x: 300 - 2 * at });
    expect(speed()).toBeCloseTo(2 / FRAME, 2);
  });

  it('takes one that stood while the page was busy for the slower of the two', () => {
    const { goes, speed } = down();
    isBusy = true;
    pass(200);
    goes(240);
    expect(speed()).toBeCloseTo(0.3, 2);
  });
});

it('reads the time of an event only by the same clock', () => {
  pass(5000);
  const at = (timeStamp: number) => timeOf({ timeStamp } as Event);
  expect(at(now() - 120)).toBe(now() - 120);
  for (const other of [0, now() + 50, Date.now()]) expect(at(other)).toBe(now());
  expect(pointsOf({} as PointerEvent)).toEqual([]);
  const each = { timeStamp: now() - 30, clientX: 12 };
  const ev = { getCoalescedEvents: () => [each] } as unknown as PointerEvent;
  expect(pointsOf(ev)).toEqual([{ time: now() - 30, x: 12 }]);
});

it('hears of no frame any more once the finger is gone', () => {
  const { pace } = down();
  pass(100);
  expect(frames).toHaveLength(1);
  pace.end();
  expect(frames).toHaveLength(0);
});
