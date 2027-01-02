/** What a hand does to weeks and columns on their way somewhere (`rendering/month-track.ts`). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANDING } from '../src/rendering/landing';
import { DOWN, MonthTrack } from '../src/rendering/month-track';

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

it.each([
  ['in one gesture, whose wheels keep coming', 20, 1],
  ['again in the next gesture, after a quiet', LANDING.quiet, 2],
])(
  'that scroll natively are put back once as a week gets taller %s',
  async (_name, apart, writes) => {
    const own = document.body.appendChild(document.createElement('div'));
    let [pitch, puts] = [100, 0];
    const counted = {
      ...DOWN,
      put: (at: HTMLElement, px: number) => {
        puts += 1;
        DOWN.put(at, px);
      },
    };
    const native = new MonthTrack(
      () => own,
      () => pitch,
      () => undefined,
      () => undefined,
      undefined,
      counted,
      undefined,
      undefined,
      true,
    );
    native.syncTrack(10);
    const scrolled = (px: number) => {
      own.scrollTop = px;
      own.dispatchEvent(new Event('scroll'));
    };
    own.dispatchEvent(new WheelEvent('wheel', { deltaY: 40 }));
    scrolled(1040);
    puts = 0;
    // Momentum runs on as the week gets taller twice, with another wheel of the gesture between.
    pitch = 110;
    native.syncTrack(10);
    expect(puts).toBe(1);
    await vi.advanceTimersByTimeAsync(apart);
    own.dispatchEvent(new WheelEvent('wheel', { deltaY: 40 }));
    scrolled(own.scrollTop + 40);
    pitch = 120;
    native.syncTrack(10);
    expect(puts).toBe(writes);
    native.leaveTrack();
    own.remove();
  },
);

/** Sends them on with the scroll of the list beside them. */
const follow = (top: number) => track.moveTo(top, undefined, undefined, true);

describe('on a page busy with the scroll', () => {
  let made: Array<{
    frames: Keyframe[];
    duration: number;
    startTime?: number;
    currentTime: number;
  }>;
  /** How far they have to come as the card asks, going a pixel a millisecond. */
  let far: number;
  const px = ({ transform }: Keyframe) =>
    parseFloat(/\(([-\d.]+)px/.exec(String(transform))?.[1] ?? '0');

  beforeEach(() => {
    [made, far] = [[], 200];
    weeks.animate = ((frames: Keyframe[], { duration }: { duration: number }) => {
      const slide = {
        ...{ playState: 'running', effect: { target: weeks }, cancel: () => undefined },
        // On its way by then, past what it waited.
        ...{ frames, duration, currentTime: 200 },
      };
      made.push(slide);
      return slide;
    }) as unknown as typeof weeks.animate;
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        readonly m42 = far + 200 - (made[made.length - 1]?.currentTime ?? 200);
      },
    );
  });

  it('set out with the picture that first shows them, and come on as they did until then', async () => {
    follow(13);
    // A page that takes 90 ms for a frame.
    vi.stubGlobal('requestAnimationFrame', (next: () => void) => setTimeout(next, 90));
    follow(14);
    await vi.advanceTimersByTimeAsync(100);
    follow(15);
    const [comes, sets, rests] = made[2].frames;
    const waits = (sets.offset as number) * made[2].duration;
    expect(waits).toBeGreaterThan(80);
    expect(waits).toBeLessThan(110);
    expect(made[2].duration - waits).toBeCloseTo(LANDING.slide, 5);
    expect(made[2].startTime).toBeCloseTo(performance.now(), 5);
    // 200 px were left, and a row comes to that; as many of them are gone by then as it waits.
    expect(px(comes)).toBeCloseTo(300, 5);
    expect(px(sets)).toBeCloseTo(300 - waits, 5);
    expect(rests.transform).toBe('none');
  });

  it('come on over the week they are sent to, passing it just then', () => {
    follow(13);
    // In the three frames it waits before any was measured, 50 of these go by, and the week is 100.
    far = 150;
    follow(12);
    const [comes, sets] = made[1].frames;
    expect(Math.abs(px(sets))).toBeLessThan(1);
    expect(Math.abs(px(comes))).toBeGreaterThan(40);
  });

  it('begin with their first picture where a hand let go of them', () => {
    track.moveTo(13, 300, 1);
    expect(made[0].frames).toHaveLength(2);
    expect(made[0].duration).toBe(300);
    expect(made[0].startTime).toBeUndefined();
  });
});

describe('seen on the way', () => {
  /** A slide that plays its keyframes by the clock, as a browser does. */
  class Playing {
    startTime = performance.now();
    readonly effect = { target: weeks };
    private _isOver = false;

    constructor(
      private readonly _frames: Keyframe[],
      private readonly _ms: number,
    ) {}

    get currentTime(): number {
      return performance.now() - this.startTime;
    }

    set currentTime(at: number) {
      this.startTime = performance.now() - at;
    }

    get playState(): string {
      return this._isOver ? 'idle' : this.currentTime < this._ms ? 'running' : 'finished';
    }

    cancel(): void {
      this._isOver = true;
    }

    /** How far what is drawn is moved by now, in pixels. */
    get px(): number {
      if (this.playState !== 'running') return 0;
      const at = Math.max(0, this.currentTime) / this._ms;
      const all = this._frames.map(({ transform, offset, easing }, index) => ({
        px: parseFloat(/\(([-\d.]+)px/.exec(String(transform))?.[1] ?? '0'),
        at: offset ?? index / (this._frames.length - 1),
        by: /bezier\(([^)]+)/
          .exec(easing ?? '')?.[1]
          .split(',')
          .map(Number),
      }));
      const next = all.findIndex((frame) => frame.at > at);
      const [from, to] = [all[next - 1], all[next]];
      const share = (at - from.at) / (to.at - from.at);
      return from.px + (to.px - from.px) * (from.by ? eased(from.by, share) : share);
    }
  }

  /** Where a `cubic-bezier()` is at a time. */
  function eased([x1, y1, x2, y2]: number[], at: number): number {
    const on = (a: number, b: number, t: number) =>
      3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    let [low, high] = [0, 1];
    for (let step = 0; step < 30; step += 1) {
      const t = (low + high) / 2;
      if (on(x1, x2, t) < at) low = t;
      else high = t;
    }
    return on(y1, y2, low);
  }

  let playing: Playing | undefined;
  const seen = () => box.scrollTop - (playing?.px ?? 0);
  /** Where they are seen, a millisecond at a time. */
  const film = async (ms: number) => {
    const places: number[] = [];
    for (let at = 0; at < ms; at += 1) {
      places.push(seen());
      await vi.advanceTimersByTimeAsync(1);
    }
    return places;
  };

  beforeEach(async () => {
    track.leaveTrack();
    playing = undefined;
    weeks.animate = ((frames: Keyframe[], { duration }: { duration: number }) =>
      (playing = new Playing(frames, duration))) as unknown as typeof weeks.animate;
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        readonly m42 = playing?.px ?? 0;
      },
    );
    track.syncTrack(10);
    await vi.advanceTimersByTimeAsync(1000);
  });

  it.each([5, 30, 49])(
    'stay where they are as they are sent back %i ms later, before they set out',
    async (ms) => {
      follow(11);
      const places = await film(ms);
      follow(10);
      places.push(...(await film(600)));
      expect(Math.max(...places.map((place) => Math.abs(place - 1000)))).toBeLessThan(1);
    },
  );

  it.each([5, 30, 49, 60, 90, 150, 250])(
    'go on to another week %i ms later without a step back or a leap',
    async (ms) => {
      follow(11);
      const places = await film(ms);
      follow(12);
      places.push(...(await film(600)));
      const steps = places.slice(1).map((place, index) => place - places[index]);
      expect(Math.min(...steps)).toBeGreaterThan(-0.01);
      expect(Math.max(...steps)).toBeLessThan(5);
      expect(places[places.length - 1]).toBe(1200);
    },
  );

  it.each([20, 40, 90])(
    'go on all the while as weeks go by every %i ms, and never further at once than without a wait',
    async (ms) => {
      /** Where they are seen in each picture of a second in which so many weeks go by. */
      const pictures = async (send: (top: number) => void) => {
        const places: number[] = [];
        for (let at = 0; at < 1000; at += 1) {
          if (at % ms === 0) send(11 + at / ms);
          if (at % 16 === 0) places.push(seen());
          await vi.advanceTimersByTimeAsync(1);
        }
        return places;
      };
      const most = (places: number[]) =>
        Math.max(...places.slice(1).map((place, index) => place - places[index]));
      const base = await pictures((top) => track.moveTo(top));
      track.leaveTrack();
      playing = undefined;
      track.syncTrack(10);
      await vi.advanceTimersByTimeAsync(1000);
      const places = await pictures(follow);
      expect(most(places)).toBeLessThan(most(base) + 100);
      // Three frames until they set out, and none in which they stand from there.
      const stands = places.slice(5).filter((place, index) => place - places[index + 4] < 0.5);
      expect(stands).toEqual([]);
      expect(places[places.length - 1]).toBeGreaterThan(base[base.length - 1] - 400);
    },
  );

  it('set out at once for a key or a press, and go on from where they are seen', async () => {
    track.moveTo(11);
    const places = await film(33);
    expect(places[places.length - 1]).toBeGreaterThan(1040);
    follow(12);
    await film(20);
    track.moveTo(13);
    const from = seen();
    await film(34);
    expect(seen() - from).toBeGreaterThan(70);
  });

  it('measure nothing any more once they are gone', async () => {
    const frames = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', frames);
    follow(11);
    track.leaveTrack();
    // The frame never comes, as in a card off the page: what is waited for instead says nothing.
    await vi.advanceTimersByTimeAsync(1000);
    track.syncTrack(10);
    follow(11);
    const places = await film(60);
    expect(places[places.length - 1]).toBeGreaterThan(1005);
  });
});
