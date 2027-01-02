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
        ...{ frames, duration, currentTime: 40 },
      };
      made.push(slide);
      return slide;
    }) as unknown as typeof weeks.animate;
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        readonly m42 = far + 40 - (made[made.length - 1]?.currentTime ?? 40);
      },
    );
  });

  it('set out with the picture that first shows them, and come on as they did until then', async () => {
    track.moveTo(13);
    // A page that takes 90 ms for a frame.
    vi.stubGlobal('requestAnimationFrame', (next: () => void) => setTimeout(next, 90));
    track.moveTo(14);
    await vi.advanceTimersByTimeAsync(100);
    track.moveTo(15);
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
    track.moveTo(13);
    // In the three frames it waits before any was measured, 50 of these go by, and the week is 100.
    far = 150;
    track.moveTo(12);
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
