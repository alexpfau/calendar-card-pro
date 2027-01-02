/**
 * How fast a finger went (`rendering/finger-pace.ts`), where the page heard all of it and where it was too
 * busy to: a silence is a finger that stood only where the page drew meanwhile.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FingerPace } from '../src/rendering/finger-pace';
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

/** What is told of a finger, at a time by its own clock. */
const at = (time: number, x = 0) => ({ timeStamp: time, clientX: x }) as unknown as PointerEvent;

type Points = ReadonlyArray<readonly [time: number, x: number]>;

/** A finger that came down at 300, and goes to the left. */
const down = (clock = 0) => {
  const pace = new FingerPace(at(now() + clock), 300);
  return {
    pace,
    /** It is heard to be at a place, by now or since a time, and by way of some others. */
    goes: (x: number, between: Points = [], time = now()) => {
      const each = between.map(([when, where]) => at(when + clock, where));
      if (each.length > 0)
        pace.hears({ getCoalescedEvents: () => each } as unknown as PointerEvent);
      return pace.goes(at(time + clock), x);
    },
    speed: (time = now()) => -pace.speed(at(time + clock)),
  };
};

describe('on a page that draws', () => {
  it.each([12, 40, 47, 48, 49, 60, 90])(
    'a finger that stood and then went %i px in a frame was that fast',
    (px) => {
      const { goes, speed } = down();
      pass(31 * FRAME);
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

  it('takes the later of two places at one time, as times may come rounded', () => {
    const { goes, speed } = down();
    goes(295);
    pass(FRAME);
    goes(280);
    goes(275);
    expect(speed()).toBeCloseTo(20 / FRAME, 2);
  });

  it('has no speed yet where all of its places are of one time', () => {
    const { goes, speed } = down();
    goes(280);
    expect(speed()).toBeCloseTo(0);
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

  it('knows that just as well where the page draws before it hears', () => {
    const { goes, speed } = down();
    isBusy = true;
    pass(200);
    for (const then of frames.splice(0)) then(now());
    expect(goes(260)).toBeCloseTo(200, 0);
    expect(speed()).toBeCloseTo(0.2, 2);
  });

  it.each([
    [70, 120],
    [113, 152],
    [153, 156],
  ])('takes no frame that came after %i ms for one it stood until: %i px', (late, px) => {
    const { goes, speed } = down();
    pass(2 * FRAME);
    goes(290);
    isBusy = true;
    pass(late);
    for (const then of frames.splice(0)) then(now());
    // Heard right after that frame, and not by it.
    vi.advanceTimersByTime(10);
    goes(290 - px);
    expect(speed()).toBeLessThan((1.1 * px) / (late + 10));
  });

  describe.each([40.5, 56, 80])('all of whose frames take %i ms', (each) => {
    /** So many of them go by, each drawn. */
    const late = (count: number): void => {
      for (let nth = 0; nth < count; nth += 1) {
        vi.advanceTimersByTime(each);
        for (const then of frames.splice(0)) then(now());
      }
    };

    it('takes a slow pull for no faster than it was, over however many', () => {
      const { goes, speed } = down();
      late(5);
      vi.advanceTimersByTime(10);
      goes(300 - 0.2 * (5 * each + 10));
      expect(speed()).toBeCloseTo(0.2, 2);
    });

    it('knows a flick after it stood by the points of its way', () => {
      const { goes, speed } = down();
      late(8);
      const began = now();
      late(1);
      vi.advanceTimersByTime(10);
      // 60 px in 40 ms, all heard as one.
      const points: Points = [8, 16, 24, 32].map((time) => [began + time, 300 - 1.5 * time]);
      goes(240, points, began + 40);
      expect(speed(began + 42)).toBeGreaterThan(0.75);
    });
  });

  it('knows one that stood by frames every 33 ms, as an iPhone draws them that saves power', () => {
    const { goes, speed } = down();
    for (let times = 0; times < 15; times += 1) {
      vi.advanceTimersByTime(33);
      for (const then of frames.splice(0)) then(now());
    }
    vi.advanceTimersByTime(10);
    goes(260);
    // The last one came right before it was heard, and it goes since then, or for a frame at least.
    expect(speed()).toBeCloseTo(40 / FRAME, 1);
  });

  /** So many places every so often, each so much on. */
  const way = (from: number, every: number, count: number, px: number): Points =>
    Array.from({ length: count }, (_, nth) => [from + nth * every, 300 - px * (nth + 1)]);

  it('goes by what the browser kept of the way: a slow drag, and a flick after it stood', () => {
    const [drag, flick] = [down(), down()];
    const began = now();
    isBusy = true;
    pass(200);
    drag.goes(256, way(began, 20, 10, 4));
    expect(drag.speed()).toBeCloseTo(0.2, 1);
    flick.goes(220, way(began + 152, FRAME, 3, 20));
    // 60 px in 48 ms, and before that 20 px in 152 ms: nothing was drawn to tell that it stood until then.
    expect(flick.speed()).toBeCloseTo((60 + (20 * FRAME) / 152) / LANDING.look, 2);
  });

  it('goes by when the finger was there, where all of it is heard at once', () => {
    const { goes, speed } = down();
    const began = now();
    isBusy = true;
    pass(200);
    // Nothing was drawn between the two of them.
    for (const time of [100, 200]) goes(300 - time / 5, [], began + time);
    expect(speed()).toBeCloseTo(0.2, 2);
  });

  it('knows a finger for one that stood by what was drawn before the silence', () => {
    const { goes, speed } = down();
    // It held for long, over a page that was busy for a moment now and then.
    for (let times = 0; times < 5; times += 1) {
      pass(900);
      isBusy = true;
      pass(90);
      isBusy = false;
    }
    pass(200);
    for (const x of [280, 260, 240]) {
      goes(x);
      pass(FRAME);
    }
    expect(speed()).toBeGreaterThan(1);
  });

  it('takes one that stood while the page was busy for the slower of the two', () => {
    const { goes, speed } = down();
    isBusy = true;
    pass(200);
    goes(240);
    expect(speed()).toBeCloseTo(0.3, 2);
  });

  it('takes a time for what it is, however long ago, and never for when it was heard', () => {
    const { goes, speed } = down();
    const began = now();
    isBusy = true;
    pass(1500);
    const points: Points = [200, 300, 400].map((time) => [began + time, 300 - time / 5]);
    goes(220, points, began + 400);
    expect(speed(began + 400)).toBeCloseTo(0.2, 2);
  });
});

describe('by another clock than the page’s', () => {
  const CLOCKS = [
    ['ahead of it, as one that counts from 1970', 1.8e12],
    ['far behind, before 0', -1e7],
  ] as const;

  it.each(CLOCKS)('tells by what was drawn that it stood: %s', (_name, clock) => {
    const { goes, speed } = down(clock);
    pass(31 * FRAME);
    goes(260);
    expect(speed()).toBeCloseTo(40 / FRAME, 1);
  });

  it.each(CLOCKS)('goes by the times between: %s', (_name, clock) => {
    const { goes, speed } = down(clock);
    const began = now();
    isBusy = true;
    pass(1500);
    const points: Points = [200, 300, 400].map((time) => [began + time, 300 - time / 5]);
    goes(220, points, began + 400);
    expect(speed(began + 400)).toBeCloseTo(0.2, 2);
  });

  it('has no speed where it tells no time at all', () => {
    const pace = new FingerPace(at(0), 300);
    pass(FRAME);
    pace.goes(at(0), 240);
    expect(pace.speed(at(0))).toBe(0);
  });
});

it('hears of no frame any more once the finger is gone', () => {
  const { pace } = down();
  pass(100);
  expect(frames).toHaveLength(1);
  pace.end();
  expect(frames).toHaveLength(0);
});
