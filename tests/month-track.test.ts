/** What a hand does to weeks and columns on their way somewhere (`rendering/month-track.ts`). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

it('that scroll natively take a wheel that comes as the card slides them into its one write', async () => {
  const own = document.body.appendChild(document.createElement('div'));
  const drawn = own.appendChild(document.createElement('div'));
  drawn.className = 'month-track-weeks';
  drawn.animate = weeks.animate;
  const puts: number[] = [];
  const counted = {
    ...DOWN,
    put: (at: HTMLElement, px: number) => {
      puts.push(px);
      DOWN.put(at, px);
    },
  };
  const own_ = new MonthTrack(
    () => own,
    () => 100,
    () => undefined,
    () => undefined,
    undefined,
    counted,
    undefined,
    undefined,
    true,
  );
  [left, puts.length] = [0, 0];
  own_.syncTrack(10);
  own_.moveTo(12);
  left = 170;
  puts.length = 0;
  const wheel = new WheelEvent('wheel', { deltaY: -60, cancelable: true });
  own.dispatchEvent(wheel);
  // Painted 30 px on from 1000, and the wheel's 60 px back from there, in one write it can't add to.
  expect([wheel.defaultPrevented, puts]).toEqual([true, [970]]);
  left = 0;
  await vi.advanceTimersByTimeAsync(2000);
  expect(puts).toEqual([970]);
  // A wheel once the slide is over goes as it comes: nothing holds it back.
  const after = new WheelEvent('wheel', { deltaY: -60, cancelable: true });
  own.dispatchEvent(after);
  expect(after.defaultPrevented).toBe(false);
  own_.leaveTrack();
  own.remove();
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
