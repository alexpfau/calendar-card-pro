/** How a scroll comes to rest (`rendering/landing.ts`): where, when, and with what of its own movement. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { glide, keepNotch, paceOf } from '../src/rendering/glide';
import { LANDING, Landing, MOMENTUM, type Rest, landsOn, restNear } from '../src/rendering/landing';
import { MonthDays } from '../src/rendering/month-days';

/** Days of 40 one under another in a room of 200, or of the heights given. */
const starts = (bySteps: boolean, ...heights: number[]) => {
  const tops = [0];
  for (const height of heights.length ? heights : Array(20).fill(40)) {
    tops.push(tops[tops.length - 1] + height);
  }
  return { tops, room: 200, most: tops[tops.length - 1] - 200, bySteps };
};

describe('where a scroll rests', () => {
  it.each([
    ['on goes on', 1, false, 90, 130, 3],
    ['back goes back', -1, false, 110, 70, 2],
    ['never back though the one behind is nearer', 1, false, 82, 85, 3],
    ['never on though the one before is nearer', -1, false, 78, 75, 1],
    ['standing a bit past one returns to it', 1, true, 88, 88, 2],
    ['standing a good way past one goes on', 1, true, 95, 95, 3],
    ['the same on the way back', -1, true, 65, 65, 1],
    ['a scroll without a way rests on the nearest', 0, true, 99, 99, 2],
  ] as const)('days of a line: %s', (_name, way, isStill, at, end, day) => {
    expect(restNear(starts(true), at, end, way, isStill)).toBe(day);
  });

  it.each([
    ['close before one, on to it', 1, 270, 290, 1],
    ['in the middle of a long day, not at all', 1, 120, 150, -1],
    ['close past one, not back', 1, 310, 320, -1],
    ['close to one on the way back', -1, 330, 310, 1],
  ] as const)('days that may be long: %s', (_name, way, at, end, day) => {
    expect(restNear(starts(false, 300, 300, 300), at, end, way, false)).toBe(day);
  });

  it('treats a line higher than the room as a long one, and leaves either end alone', () => {
    expect(restNear(starts(true, 300, 40, 400), 120, 150, 1, false)).toBe(-1);
    expect(restNear(starts(true), 590, 600, 1, false)).toBe(-1);
    expect(restNear(starts(true), 5, 0, -1, false)).toBe(-1);
  });

  it('takes one it stands on for no movement', () => {
    expect(landsOn(0, 0, 0, true)).toBe(0);
    expect(restNear(starts(true), 80, 80, 0, true)).toBe(-1);
  });
});

describe('when it does', () => {
  let at = 0;
  let box: HTMLElement;
  let landed: Array<{ to: number; ms: number; at: number }>;
  let landing: Landing;
  /** Scrolls by so much in each frame. */
  const move = async (...frames: number[]) => {
    for (const by of frames) {
      await vi.advanceTimersByTimeAsync(16);
      at += by;
      landing.scrolled();
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('CSS', { supports: () => false });
    at = 0;
    landed = [];
    box = document.createElement('div');
    landing = new Landing({
      box: () => box,
      at: () => at,
      rests: (end, way, isStill) => {
        const day = Math.floor(end / 100);
        const to = 100 * (day + landsOn(end / 100 - day, at / 100 - day, way, isStill));
        return () => to;
      },
      land: (rest: Rest, ms) => landed.push({ to: rest(), ms, at }),
    });
    landing.stop();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('carries a finger’s movement on, at the speed it has, before that has died', async () => {
    landing.finger(true);
    await move(12, 12, 12, 12);
    landing.finger(false);
    for (let by = 12; landed.length === 0 && by > 0.1; by *= 0.95) await move(by);
    const [{ to, ms, at: from }] = landed;
    expect(to).toBeGreaterThan(from);
    expect(ms).toBeGreaterThanOrEqual(LANDING.slide);
    expect(ms).toBeLessThanOrEqual(MOMENTUM.most.longest);
    // Nothing waited, and nothing moves the box by itself any more, until a finger is back.
    expect(box.style.overflow).toBe('hidden');
    landing.finger(true);
    expect(box.style.overflow).toBe('');
  });

  it('does nothing while a finger is down, and lands as soon as one that stood is lifted', async () => {
    landing.finger(true);
    await move(12, 12, 12);
    await vi.advanceTimersByTimeAsync(2000);
    expect(landed).toEqual([]);
    landing.finger(false);
    await vi.advanceTimersByTimeAsync(LANDING.lift);
    expect(landed).toEqual([{ to: 100, ms: LANDING.slide, at: 36 }]);
    expect(box.style.overflow).toBe('');
  });

  it('brings one to rest that a finger only stopped, once that is lifted', async () => {
    landing.finger(true);
    await move(12, 12, 12);
    landing.finger(false);
    await move(12);
    landing.finger(true);
    await vi.advanceTimersByTimeAsync(300);
    landing.finger(false);
    expect(landed).toEqual([]);
    await vi.advanceTimersByTimeAsync(LANDING.lift);
    expect(landed).toEqual([{ to: 100, ms: LANDING.slide, at: 48 }]);
    // At rest by then, one that is touched stays.
    landing.finger(true);
    landing.finger(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toHaveLength(1);
  });

  it('brings what the card scrolled to rest from where a hand stopped it, on the way it went', async () => {
    at = 40;
    landing.takenOver(1);
    landing.byHand();
    await vi.advanceTimersByTimeAsync(LANDING.quiet);
    expect(landed).toEqual([{ to: 100, ms: LANDING.slide, at: 40 }]);
    // Or the way the hand goes from there.
    at = 60;
    landing.takenOver(1);
    landing.byHand();
    await move(-6);
    await vi.advanceTimersByTimeAsync(LANDING.quiet);
    expect(landed[1]).toEqual({ to: 0, ms: LANDING.slide, at: 54 });
  });

  it('takes no fling for over that goes on unsaid', async () => {
    landing.finger(true);
    await move(12, 12, 12);
    landing.finger(false);
    for (const by of [80, 60, 40]) {
      at += by;
      await vi.advanceTimersByTimeAsync(LANDING.quiet);
    }
    expect(landed).toEqual([]);
    await vi.advanceTimersByTimeAsync(LANDING.quiet);
    expect(landed).toHaveLength(1);
  });

  it('waits for a wheel to end, whose one jump says which way it went', async () => {
    landing.byHand();
    await move(30);
    await vi.advanceTimersByTimeAsync(LANDING.quiet - 1);
    expect(landed).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(landed).toEqual([{ to: 100, ms: LANDING.slide, at: 30 }]);
  });
});

it.each([
  [0.7, 44],
  [1.5, 44],
  [2.4, 100],
  [0.9, 276],
  [1.3, 276],
  [2.2, 276],
  [3.1, 276],
])(
  'keeps the reach of a fling on an iPad, and its speed: %s px a ms, steps of %spx',
  (fast, step) => {
    vi.useFakeTimers();
    vi.stubGlobal('CSS', { supports: () => true });
    let at = 3 * step;
    const landed: Array<{ to: number; ms: number; at: number; speed: number; handed: number }> = [];
    let speed = fast;
    const landing = new Landing({
      box: () => document.createElement('div'),
      at: () => at,
      rests: (end, way, isStill) => {
        const day = Math.floor(end / step);
        return () => step * (day + landsOn(end / step - day, at / step - day, way, isStill));
      },
      land: (rest, ms, handed) => landed.push({ to: rest(), ms, at, speed, handed }),
    });
    landing.stop();
    landing.finger(true);
    const frame = () => {
      vi.advanceTimersByTime(1000 / 60);
      at += speed * (1000 / 60);
      landing.scrolled();
    };
    for (let count = 0; count < 6; count += 1) frame();
    landing.finger(false);
    const end = at + speed / (1 - 0.998);
    while (landed.length === 0 && speed > 0.001) {
      speed *= 0.998 ** (1000 / 60);
      frame();
    }
    const [{ to, ms, at: from, speed: had, handed }] = landed;
    expect(Math.abs(to - end)).toBeLessThanOrEqual(step / 2 + 6);
    // The slide sets off as `carried` has it, at the speed it was handed.
    const begins = (paceOf(handed, to - from, ms) * (to - from)) / ms;
    expect(begins / had).toBeGreaterThan(0.85);
    expect(begins / had).toBeLessThan(1.35);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  },
);

it.each([
  [0.55, 336],
  [0.8, 336],
  [0.6, 276],
  [1.2, 276],
])('never speeds a short flick up again elsewhere: %s px a ms, steps of %spx', (fast, step) => {
  vi.useFakeTimers();
  vi.stubGlobal('CSS', { supports: () => false });
  let at = 80;
  let speed = fast;
  const starts: number[] = [];
  const landing = new Landing({
    box: () => document.createElement('div'),
    at: () => at,
    rests: (end, way, isStill) => {
      const day = Math.floor(end / step);
      return () => step * (day + landsOn(end / step - day, at / step - day, way, isStill));
    },
    land: (rest, ms, from) =>
      starts.push((paceOf(from, rest() - at, ms) * Math.abs(rest() - at)) / ms / speed),
  });
  landing.stop();
  landing.finger(true);
  const frame = () => {
    vi.advanceTimersByTime(1000 / 60);
    at += speed * (1000 / 60);
    landing.scrolled();
  };
  for (let count = 0; count < 6; count += 1) frame();
  landing.finger(false);
  while (starts.length === 0 && speed > 0.001) {
    speed *= 0.996 ** (1000 / 60);
    frame();
  }
  expect(starts[0]).toBeLessThan(1.5);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([-1, 0, 1])(
  'takes a fling to the week it ends by, however a frame comes (%i ms)',
  async (late) => {
    // An iPad's own, which ended at 922: from 599 on, by the time since the finger lifted.
    // prettier-ignore
    const film = [
      [599, 677], [616, 685], [633, 693], [649, 701], [666, 708], [683, 715], [699, 722], [716, 729],
      [733, 735], [749, 742], [766, 748], [783, 754], [799, 759], [816, 765], [833, 770], [849, 775],
      [866, 780], [883, 785], [899, 790], [916, 794], [933, 799], [949, 803], [966, 807], [983, 811],
      [999, 815], [1016, 818], [1033, 822], [1049, 825], [1066, 829], [1083, 832], [1099, 835], [1116, 838],
      [1133, 841], [1149, 844], [1166, 846], [1183, 849], [1199, 852], [1216, 854], [1233, 856], [1249, 859],
      [1266, 861], [1283, 863], [1299, 865], [1316, 867], [1333, 869],
    ];
    vi.useFakeTimers();
    vi.stubGlobal('CSS', { supports: () => true });
    let at = 660;
    const landed: number[] = [];
    const landing = new Landing({
      box: () => document.createElement('div'),
      at: () => at,
      rests: (end, way, isStill) => {
        const [to, from] = [(end + 8) / 100, (at + 8) / 100];
        const week = Math.floor(to);
        const top = 100 * (week + landsOn(to - week, from - week, way, isStill)) - 8;
        return () => top;
      },
      land: (rest) => landed.push(rest()),
    });
    landing.stop();
    landing.finger(true);
    at = 668;
    landing.scrolled();
    landing.finger(false);
    let now = 583;
    for (const [time, to] of film) {
      const next = time + (to === 748 ? late : 0);
      await vi.advanceTimersByTimeAsync(next - now);
      now = next;
      at = to;
      if (landed.length === 0) landing.scrolled();
    }
    expect(landed).toEqual([892]);
    landing.leave();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  },
);

describe('a finger a busy page hears of once', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** A box that decides where it rests as the finger lifts, and puts it back at its start as it is braked. */
  const released = () => {
    vi.useFakeTimers();
    vi.stubGlobal('CSS', { supports: () => false });
    let overflow = '';
    const box = {
      scrollLeft: 1000,
      scrollTop: 0,
      style: {
        get overflow() {
          return overflow;
        },
        set overflow(value: string) {
          overflow = value;
          if (value === 'hidden') box.scrollLeft = 0;
        },
        removeProperty: () => (overflow = ''),
      },
    };
    const heard = { speeds: [] as number[], from: [] as number[] };
    const landing = new Landing({
      box: () => box as unknown as HTMLElement,
      at: () => box.scrollLeft,
      rests: () => () => 1100,
      release: (speed) => {
        heard.speeds.push(speed);
        return { rest: () => 1100, ms: 200 };
      },
      land: () => heard.from.push(box.scrollLeft),
    });
    landing.stop();
    return { box, heard, landing };
  };

  it('takes the speed from where the finger came down, and the box from where the brake found it', async () => {
    const { box, heard, landing } = released();
    landing.finger(true);
    await vi.advanceTimersByTimeAsync(32);
    box.scrollLeft += 40;
    landing.scrolled();
    landing.finger(false);
    expect(heard.speeds).toEqual([40 / 32]);
    expect(box.style.overflow).toBe('hidden');
    // An iPhone put it back at its start as it was braked: it slides on from where the finger left it.
    expect(heard.from).toEqual([1040]);
    expect(box.scrollLeft).toBe(1040);
  });

  it('slides on from where the brake found the box, though that put it back at its start', async () => {
    const { box, heard, landing } = released();
    landing.finger(true);
    for (const by of [20, 20]) {
      await vi.advanceTimersByTimeAsync(16);
      box.scrollLeft += by;
      landing.scrolled();
    }
    landing.finger(false);
    expect(box.style.overflow).toBe('hidden');
    expect([heard.from, box.scrollLeft]).toEqual([[1040], 1040]);
  });

  it('takes the speed from what the box did, whether its scroll is told of before the lift or after', async () => {
    const { box, heard, landing } = released();
    landing.finger(true);
    await vi.advanceTimersByTimeAsync(32);
    box.scrollLeft += 40;
    landing.finger(false);
    landing.scrolled();
    expect(heard.speeds).toEqual([40 / 32]);
  });

  it('takes the speed of a flick from where it set off, though the finger stood a while before', async () => {
    const { box, heard, landing } = released();
    landing.finger(true);
    await vi.advanceTimersByTimeAsync(200);
    for (let frame = 0; frame < 3; frame += 1) {
      await vi.advanceTimersByTimeAsync(16);
      box.scrollLeft += 24;
      landing.scrolled();
    }
    landing.finger(false);
    expect(heard.speeds).toHaveLength(1);
    expect(heard.speeds[0]).toBeCloseTo(1.5);
  });

  it('takes none from a finger that stood before it lifted', async () => {
    const { box, heard, landing } = released();
    landing.finger(true);
    await vi.advanceTimersByTimeAsync(32);
    box.scrollLeft += 40;
    landing.scrolled();
    await vi.advanceTimersByTimeAsync(400);
    landing.finger(false);
    expect(heard.speeds).toEqual([0]);
    expect(box.style.overflow).toBe('');
  });
});

describe('a wheel in the frame the card scrolled in', () => {
  const box = document.createElement('div');
  const back = new WheelEvent('wheel', { deltaY: -69 });
  beforeEach(() => {
    vi.useFakeTimers();
    box.scrollTop = 147;
  });
  afterEach(() => vi.useRealTimers());

  it('gets what the browser dropped of it', async () => {
    keepNotch(box, back, 147);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(78);
  });

  it('gets nothing twice', async () => {
    // Had by the time it was said, or a frame later.
    keepNotch(box, back, 216);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(147);
    keepNotch(box, back, 147);
    await vi.advanceTimersByTimeAsync(16);
    box.scrollTop = 78;
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(78);
  });

  it('gets it in a later frame too, though the first was had', async () => {
    box.scrollTop = 0;
    const [first, second] = [50, 90].map((deltaY) => new WheelEvent('wheel', { deltaY }));
    keepNotch(box, first, 0);
    box.scrollTop = 50;
    await vi.advanceTimersByTimeAsync(16);
    box.dispatchEvent(second);
    keepNotch(box, second, 50);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(140);
  });

  it('gets it from where a list moves along with its days, and waits no longer than that is there', async () => {
    const root = document.createElement('div');
    root.append(box);
    box.className = 'month-days';
    box.append(document.createElement('div'));
    const days = new MonthDays({ root: () => root } as never) as unknown as {
      _observe(list: Element): void;
      _put: number;
      _lands: () => number;
      _keepWheel(list: Element, at: number): void;
      leave(): void;
    };
    days._observe(box);
    const wheeled = (glides: boolean): void => {
      box.scrollTop = days._put = 100;
      if (glides) days._lands = () => 100;
      box.dispatchEvent(new WheelEvent('wheel', { deltaY: 50 }));
      box.scrollTop = 300;
      days._keepWheel(box, 100);
    };
    for (const glides of [true, false]) {
      wheeled(glides);
      await vi.advanceTimersByTimeAsync(200);
      expect(box.scrollTop).toBe(350);
      wheeled(glides);
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      days.leave();
      expect(vi.getTimerCount()).toBe(0);
      days._observe(box);
    }
  });

  /** A notch more, which the browser scrolls the box by, if it does. */
  const more = (by: number, had = by) => {
    box.scrollTop += had;
    box.dispatchEvent(new WheelEvent('wheel', { deltaY: by }));
  };

  it.each([[[-64]], [[-32, -16, -8, -4]], [[-69]]])(
    'gets it though others followed that were heard (%j)',
    async (others) => {
      keepNotch(box, back, 147);
      for (const by of others) {
        await vi.advanceTimersByTimeAsync(16);
        more(by);
      }
      await vi.advanceTimersByTimeAsync(200);
      const all = others.reduce((sum, by) => sum + by, 147 - 69);
      expect(box.scrollTop).toBe(Math.max(0, all));
    },
  );

  it('gets nothing twice where others followed', async () => {
    keepNotch(box, back, 147);
    await vi.advanceTimersByTimeAsync(16);
    more(-20, -89);
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(58);
    // Nor where the browser takes its time over all of it.
    box.scrollTop = 147;
    keepNotch(box, back, 147);
    await vi.advanceTimersByTimeAsync(16);
    more(-69, 0);
    for (let at = 147; at > 9; at -= 6) {
      box.scrollTop = at - 6;
      await vi.advanceTimersByTimeAsync(16);
    }
    await vi.advanceTimersByTimeAsync(200);
    expect(box.scrollTop).toBe(9);
  });

  it.each(['pointerdown', 'touchstart', 'keydown'])(
    'leaves it once there is a %s',
    async (type) => {
      keepNotch(box, back, 147);
      await vi.advanceTimersByTimeAsync(16);
      window.dispatchEvent(new Event(type));
      await vi.advanceTimersByTimeAsync(200);
      expect(box.scrollTop).toBe(147);
    },
  );
});

it('hears a busy page’s scrolls late without taking a fling for over', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('CSS', { supports: () => true });
  let at = 0;
  const land = vi.fn();
  const landing = new Landing({
    box: () => document.createElement('div'),
    at: () => at,
    rests: () => () => 600,
    land,
  });
  landing.finger(true);
  for (const by of [15, 15, 15]) {
    await vi.advanceTimersByTimeAsync(16);
    at += by;
    landing.scrolled();
  }
  landing.finger(false);
  for (const by of [90, 80, 70]) {
    await vi.advanceTimersByTimeAsync(110);
    at += by;
    landing.scrolled();
  }
  expect(land).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('takes no single reading for where a fling ends', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('CSS', { supports: () => false });
  let at = 0;
  const landed: number[] = [];
  const landing = new Landing({
    box: () => document.createElement('div'),
    at: () => at,
    rests: (end) => () => 100 * Math.round(end / 100),
    land: (rest) => landed.push(rest()),
  });
  landing.finger(true);
  const move = async (by: number, ms = 16) => {
    await vi.advanceTimersByTimeAsync(ms);
    at += by;
    landing.scrolled();
  };
  for (const by of [16, 16, 16, 16]) await move(by);
  landing.finger(false);
  // One frame that brought next to nothing, late: by its speed alone the fling would be over.
  await move(16);
  await move(1, 90);
  expect(landed).toEqual([]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('leaves a list that springs back to its end alone', () => {
  const list = starts(true, 60, 60, 60, 60, 60, 60);
  expect(list.most).toBe(160);
  expect(restNear(list, 172, 150, -1, false)).toBe(-1);
  expect(restNear(list, 160, 160, -1, true)).toBe(-1);
  expect(restNear(list, -8, 20, 1, false)).toBe(-1);
  expect(restNear(list, 150, 130, -1, false)).toBeGreaterThan(0);
});

it('goes to where a day stands by then, though others came in above it on the way', async () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  box.scrollTop = 70;
  let day = 100;
  const done = vi.fn();
  glide(box, () => day, 240, done);
  await vi.advanceTimersByTimeAsync(100);
  day = 400;
  box.scrollTop += 300;
  await vi.advanceTimersByTimeAsync(16);
  expect(box.scrollTop).toBeGreaterThan(380);
  await vi.advanceTimersByTimeAsync(200);
  expect(box.scrollTop).toBe(400);
  expect(done).toHaveBeenCalledOnce();
  vi.useRealTimers();
});

describe('for who wants less motion', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is there at once, and says so unless something else took the box first', async () => {
    const box = document.createElement('div');
    const done = vi.fn();
    glide(box, () => 40, 240, done);
    expect(box.scrollTop).toBe(40);
    await Promise.resolve();
    expect(done).toHaveBeenCalledOnce();
    expect(glide(box, () => 80, 240, done)()).toBe(80);
    await Promise.resolve();
    expect(done).toHaveBeenCalledOnce();
  });
});

it('waits no longer for a wheel once the box is let go of', () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  const until = new AbortController();
  const wheel = new WheelEvent('wheel', { deltaY: 50 });
  keepNotch(box, wheel, 0, 'scrollTop', until.signal);
  until.abort();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(500);
  expect(box.scrollTop).toBe(0);
  keepNotch(box, wheel, 0, 'scrollTop', new AbortController().signal);
  vi.advanceTimersByTime(500);
  expect(box.scrollTop).toBe(50);
  vi.useRealTimers();
});

it('hears all of a wheel’s turns with one wait, and makes up for those dropped', () => {
  vi.useFakeTimers();
  const box = document.createElement('div');
  const frames = vi.spyOn(globalThis, 'requestAnimationFrame');
  const turn = () => {
    const wheel = new WheelEvent('wheel', { deltaY: 50 });
    box.dispatchEvent(wheel);
    keepNotch(box, wheel, box.scrollTop);
  };
  // Two in the frame the browser drops, and a hundred it scrolls by.
  turn();
  turn();
  vi.advanceTimersByTime(17);
  for (let at = 0; at < 100; at += 1) {
    box.scrollTop += 50;
    turn();
  }
  expect(frames.mock.calls.length).toBeLessThan(4);
  vi.advanceTimersByTime(500);
  expect(box.scrollTop).toBe(102 * 50);
  vi.useRealTimers();
});

describe('what scrolls freely', () => {
  let at = 0;
  let box: HTMLElement;
  let landed: Array<{ to: number; ms: number }>;
  let stayed = 0;
  let landing: Landing;
  const move = async (...frames: number[]) => {
    for (const by of frames) {
      await vi.advanceTimersByTimeAsync(16);
      at += by;
      landing.scrolled();
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('CSS', { supports: () => false });
    [at, landed, stayed] = [0, [], 0];
    box = document.createElement('div');
    landing = new Landing(
      {
        box: () => box,
        at: () => at,
        rests: (end, way, isStill) => {
          const day = Math.floor(end / 100);
          const to = 100 * (day + landsOn(end / 100 - day, at / 100 - day, way, isStill));
          return () => to;
        },
        land: (rest: Rest, ms) => landed.push({ to: rest(), ms }),
        stays: () => (stayed += 1),
      },
      true,
    );
    landing.stop();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('leaves a finger’s movement to end where the browser ends it, close to a start or not', async () => {
    landing.finger(true);
    await move(12, 12, 12, 12);
    landing.finger(false);
    for (let by = 12; by > 0.1; by *= 0.95) await move(by);
    const end = at;
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([]);
    expect([at, stayed, box.style.overflow]).toEqual([end, 1, '']);
    // It ends within the reach of a start, which nothing pulls it to.
    expect(Math.min(end % 100, 100 - (end % 100))).toBeLessThan(LANDING.near);
    expect(end % 100).not.toBe(0);
  });

  it('nudges no fling whose movement is heard of again after a pause, until a hand is back', async () => {
    landing.finger(true);
    await move(12, 12, 12, 12);
    landing.finger(false);
    await move(10, 8);
    // A busy page hears of nothing for a while, then of the rest, which ends close to a start.
    await vi.advanceTimersByTimeAsync(400);
    await move(90 - (at % 100));
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([]);
    landing.byHand();
    await move(2);
    await vi.advanceTimersByTimeAsync(LANDING.quiet);
    expect(landed).toEqual([{ to: Math.ceil(at / 100) * 100, ms: LANDING.nudge }]);
  });

  it.each([1, 0])(
    'nudges no fling that goes on after the lift, of which %i scroll was heard before it',
    async (heard) => {
      landing.finger(true);
      await vi.advanceTimersByTimeAsync(32);
      at += 40 * heard;
      if (heard) landing.scrolled();
      landing.finger(false);
      at = Math.max(at, 40);
      // What the finger left it with carries it on, slowly by its end, to close to a start.
      for (const by of [30, 20, 12, 6, 2]) await move(by);
      expect(at).toBe(110);
      await vi.advanceTimersByTimeAsync(1000);
      expect(landed).toEqual([]);
      expect(stayed).toBe(1);
    },
  );

  /** A finger moves it so far, stands, and lifts. */
  const stand = async (...frames: number[]) => {
    landing.finger(true);
    await move(...frames);
    await vi.advanceTimersByTimeAsync(200);
    landing.finger(false);
    await vi.advanceTimersByTimeAsync(LANDING.lift);
  };

  it('takes one that stood close to a start on to it, in a nudge', async () => {
    await stand(35, 35);
    expect(landed).toEqual([{ to: 100, ms: LANDING.nudge }]);
  });

  it('takes it back where it went less than a quarter of the way', async () => {
    await stand(12, 12);
    expect(landed).toEqual([{ to: 0, ms: LANDING.nudge }]);
  });

  it('leaves one that stood far from any start where it stood', async () => {
    await stand(20, 20, 10);
    expect(landed).toEqual([]);
    expect(stayed).toBe(1);
  });

  it('nudges a wheel’s notch on to a start close by', async () => {
    landing.byHand();
    await move(70);
    await vi.advanceTimersByTimeAsync(LANDING.quiet);
    expect(landed).toEqual([{ to: 100, ms: LANDING.nudge }]);
  });

  it('takes no wheel, key or scroll of the browser back to a start it went past', async () => {
    for (const isWheel of [true, false]) {
      [at, landed, stayed] = [100, [], 0];
      landing.stop();
      if (isWheel) landing.byHand();
      await move(8);
      await vi.advanceTimersByTimeAsync(1000);
      expect([landed, at]).toEqual([[], 108]);
    }
  });

  it('leaves a finger’s movement where it ends, whether the browser tells of it before the lift or after', async () => {
    for (const isLate of [false, true]) {
      [at, landed, stayed] = [80, [], 0];
      landing.stop();
      landing.finger(true);
      for (let frame = 0; frame < 4; frame += 1) {
        await vi.advanceTimersByTimeAsync(16);
        at += 10;
        if (!isLate) landing.scrolled();
      }
      landing.finger(false);
      if (isLate) landing.scrolled();
      await vi.advanceTimersByTimeAsync(1000);
      expect([landed, at]).toEqual([[], 120]);
    }
  });

  it('goes the way a scroll went last, where it turned back before it stood', async () => {
    at = 1000;
    landing.byHand();
    await move(40, 70, -20);
    await vi.advanceTimersByTimeAsync(1000);
    expect([landed, at]).toEqual([[], 1090]);
  });

  it('goes on to the next start the way it went, where the one a view gives first is behind', async () => {
    // Days of forty pixels, as a short list has, where a step just past one is still read as in it.
    const short = new Landing(
      {
        box: () => box,
        at: () => at,
        rests: (end, way, isStill) => {
          const day = Math.floor(end / 40);
          const to = 40 * (day + landsOn(end / 40 - day, at / 40 - day, way, isStill));
          return () => to;
        },
        land: (rest: Rest, ms) => landed.push({ to: rest(), ms }),
      },
      true,
    );
    short.stop();
    at = 80;
    short.byHand();
    await vi.advanceTimersByTimeAsync(16);
    at = 88;
    short.scrolled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([{ to: 120, ms: LANDING.nudge }]);
    short.stop();
  });

  it('goes the way a trackpad went last, though by less than a pixel at a time', async () => {
    at = 1000;
    landing.byHand();
    await move(49, 49);
    for (let step = 0; step < 16; step += 1) await move(-0.5);
    await vi.advanceTimersByTimeAsync(1000);
    expect([landed, at]).toEqual([[], 1090]);
  });

  it('takes the way a new finger goes from where it finds the box, not the way the last one went', async () => {
    // Weeks of 52 pixels, as a short card has.
    const weeks = new Landing(
      {
        box: () => box,
        at: () => at,
        rests: (end, way, isStill) => {
          const week = Math.floor(end / 52);
          const to = 52 * (week + landsOn(end / 52 - week, at / 52 - week, way, isStill));
          return () => to;
        },
        land: (rest: Rest, ms) => landed.push({ to: rest(), ms }),
      },
      true,
    );
    weeks.stop();
    at = 500;
    weeks.finger(true);
    for (const by of [10, 10, 10]) {
      await vi.advanceTimersByTimeAsync(16);
      at += by;
      weeks.scrolled();
    }
    weeks.finger(false);
    // Its movement goes on to 556 before the browser says so, as a new finger comes down.
    await vi.advanceTimersByTimeAsync(16);
    at = 556;
    weeks.finger(true);
    await vi.advanceTimersByTimeAsync(16);
    at = 544;
    weeks.scrolled();
    await vi.advanceTimersByTimeAsync(200);
    weeks.finger(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([{ to: 520, ms: LANDING.nudge }]);
    weeks.stop();
  });

  it('keeps no way of the last finger for a new one that moved the box, though by less than a pixel', async () => {
    // Days of forty pixels, as a short list has.
    const short = new Landing(
      {
        box: () => box,
        at: () => at,
        rests: (end, way, isStill) => {
          const day = Math.floor(end / 40);
          const to = 40 * (day + landsOn(end / 40 - day, at / 40 - day, way, isStill));
          return () => to;
        },
        land: (rest: Rest, ms) => landed.push({ to: rest(), ms }),
      },
      true,
    );
    short.stop();
    at = 40;
    short.finger(true);
    for (const by of [12, 12, 12]) {
      await vi.advanceTimersByTimeAsync(16);
      at += by;
      short.scrolled();
    }
    short.finger(false);
    await vi.advanceTimersByTimeAsync(16);
    at = 99;
    short.scrolled();
    // Still going down as a new finger comes down, which takes it half a pixel up and stands.
    short.finger(true);
    await vi.advanceTimersByTimeAsync(16);
    at = 98.5;
    short.scrolled();
    await vi.advanceTimersByTimeAsync(300);
    short.finger(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([{ to: 80, ms: LANDING.nudge }]);
    short.stop();
  });

  it('reads the way it went at the size the box has, as it gets another', async () => {
    at = 1000;
    landing.byHand();
    await move(10);
    // Laid out at four fifths, with what it shows where it was.
    landing.rescale(0.8);
    at = 808;
    // A trackpad's half a pixel on is no way back.
    await move(0.5);
    await vi.advanceTimersByTimeAsync(1000);
    expect([landed, at]).toEqual([[], 808.5]);
  });

  it('reads a finger that turned back just before it lifted as moving, the way it went last', async () => {
    at = 1008;
    landing.finger(true);
    await move(-30, -30, 29, 33);
    landing.finger(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect([landed, at]).toEqual([[], 1010]);
  });
});
