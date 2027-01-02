/**
 * A swipe over Grid's days (backlog items 1061 and 1119): they follow the finger to the pixel, one motion
 * takes them on from there as it lifts, and where they rest is decided by what the finger did.
 *
 * Where the days are is read from what is drawn of one of them, as it is on screen, frame by frame.
 */
import { describe, expect, it, vi } from 'vitest';

import { playsOn, shiftOf } from './helpers/motions';
import {
  DONE,
  EACH_DAY,
  FRAME,
  Finger,
  type Mounted,
  ONE,
  SLOP,
  days,
  name,
  on,
  seen,
  slid,
  slidCards,
  touch,
} from './helpers/slid-card';
import { wholeDayCard } from './helpers/whole-day-card';
import { GridTrack, type GridTrackHost } from '../src/rendering/grid-track';
import { LANDING } from '../src/rendering/landing';
import { placeAt } from '../src/rendering/slide-path';
import { SWIPE, swipeMs, swipeTo } from '../src/rendering/swipe';
import { getLocalDateKey as localKey } from '../src/utils/dates';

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

/** How long after the lift the days stand, at most, in milliseconds. */
const SOON = 400;

const WORKING_WEEK = {
  start_date: 'start_of_week',
  first_day_of_week: 'monday',
  days_to_show: 5,
  time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
};

/** Where the first day in view now is on screen, wherever it goes from here. */
const follow = (card: Mounted): (() => number) => {
  const [title] = seen(card);
  return () => card.block(title)!.closest('.grid-day-body')!.getBoundingClientRect().left;
};

/** A finger takes the days so many pixels along over so many frames and lifts at once: how soon they stand. */
async function swipe(card: Mounted, by: number, frames: number, down = 0): Promise<number> {
  const finger = new Finger(card);
  await finger.goes(by, frames, down);
  finger.lifts();
  let rests = Infinity;
  for (let after = FRAME; after <= DONE; after += FRAME) {
    await card.settle(FRAME);
    if (rests === Infinity && card.card._gridRun.stands) rests = after;
  }
  return rests;
}

describe('under a finger', () => {
  it.each([
    ['', 1],
    [' from right to left', -1],
  ] as const)('the days go along to the pixel%s, and the hours stay', async (_name, sign) => {
    const card = await wholeDayCard(EACH_DAY, {}, false);
    if (sign < 0) card.card.style.direction = 'rtl';
    await card.settle(DONE);
    const body = card.block(name(0))!.closest<HTMLElement>('.grid-day-body')!;
    const { left } = body.getBoundingClientRect();
    const axis = card.card.shadowRoot.querySelector('.grid-axis') as HTMLElement;
    const finger = new Finger(card);
    for (const by of [30, 45, -20]) await finger.goes(by, 3);
    expect(body.getBoundingClientRect().left).toBeCloseTo(left - sign * 55);
    expect(axis.style.transform).toBe('');
    finger.lifts();
  });

  it('stay where they are until it has gone far enough to tell which way', async () => {
    const card = await slid();
    const left = follow(card);
    const was = left();
    touch(card.area(), 'touchstart', [200, 300]);
    touch(card.area(), 'touchmove', [194, 300]);
    expect(left()).toBe(was);
    touch(card.area(), 'touchend', [194, 300]);
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
  });

  it('stay for one that goes up or down the page, however it bends after', async () => {
    const card = await slid();
    const left = follow(card);
    const was = left();
    const finger = new Finger(card);
    await finger.goes(20, 6, 90);
    await finger.goes(120, 6);
    expect(left()).toBe(was);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
  });
});

describe('as it lifts', () => {
  it.each([
    ['on', 80],
    ['back', -80],
  ])('the days go %s from where they are, never back and never still', async (_name, by) => {
    const card = await slid();
    const left = follow(card);
    const way = Math.sign(-by);
    const finger = new Finger(card);
    await finger.goes(by, 5);
    const pace = Math.abs(by) / 5;
    let was = left();
    finger.lifts();
    expect(left()).toBeCloseTo(was);
    const steps: number[] = [];
    while (!card.card._gridRun.stands) {
      await card.settle(FRAME);
      steps.push(way * (left() - was));
      was = left();
    }
    steps.pop();
    for (const step of steps) expect(step).toBeGreaterThan(0);
    // As fast as the finger had them, and no slower at once.
    expect(steps[0]).toBeGreaterThan(0.8 * pace);
    expect(steps[0]).toBeLessThan(1.6 * pace);
  });

  it('has one motion on each piece of a day, and has the next days drawn while it plays', async () => {
    const card = await slid(ONE);
    const body = card.block(name(0))!.closest('.grid-day-body')!;
    const finger = new Finger(card);
    await finger.goes(60, 4);
    finger.lifts();
    await card.settle(5 * FRAME);
    expect(playsOn(body)).toBe(1);
    expect(card.card._gridRun._track.glides).toBe(true);
    // The day it goes to is the card's already, and the one after it is there.
    expect(card.card._pages.pageRequested).toBe(localKey(on(1)));
    expect(card.block(name(2))).toBeDefined();
    await card.settle(DONE);
    expect(playsOn(body)).toBe(0);
  });
});

describe('a finger that comes down while they are on their way', () => {
  /** Takes the days on for a day by a finger, and waits until they are well on their way. */
  const onTheirWay = async () => {
    const card = await slid(ONE);
    const body = card.block(name(0))!.closest<HTMLElement>('.grid-day-body')!;
    const first = new Finger(card);
    await first.goes(90, 4);
    first.lifts();
    await card.settle(6 * FRAME);
    const { _track: track } = card.card._gridRun;
    expect(track.glides).toBe(true);
    const at = track._base + track._shift / track._step;
    expect(at).toBeGreaterThan(0.35);
    expect(at).toBeLessThan(1);
    return { card, body, track };
  };

  it.each([
    ['on', 1],
    ['back', -1],
  ])(
    'moves them to the pixel on top of the way they go, which nothing ends: %s',
    async (_, way) => {
      const { card, body, track } = await onTheirWay();
      const plays = vi.spyOn(body, 'animate');
      const end = track._px;
      const alone = (): number => track._shift - track._slide.by;
      const second = new Finger(card);
      const was = track._shift;
      expect(alone()).toBe(was);
      await second.goes(way * 30, 2);
      // Off their way by what the finger went, from its first pixel on, and they are still on it.
      expect(track._slide.by).toBeCloseTo(way * (SLOP + 30));
      expect(shiftOf(body)).toBeCloseTo(-track._shift);
      expect(alone()).toBeGreaterThan(was);
      await second.goes(way * 60, 4);
      await card.settle(300);
      // There, they are where it has them.
      expect(track._slide).toBeNull();
      expect(shiftOf(body)).toBeCloseTo(-(end + way * (SLOP + 90)));
      expect(plays).not.toHaveBeenCalled();
      second.lifts();
      await card.settle(DONE);
      expect(seen(card)).toEqual([name(way > 0 ? 2 : 0)]);
    },
  );

  it('never has them fall back in swipe after swipe, nor sets one motion off anew', async () => {
    const { card, body, track } = await onTheirWay();
    const plays = vi.spyOn(body, 'animate');
    const at = (): number => track._base * track._step + track._shift;
    let was = at();
    let most = 0;
    for (let swipes = 0; swipes < 3; swipes += 1) {
      const finger = new Finger(card);
      for (let frame = 0; frame < 4; frame += 1) {
        await finger.goes(20, 1);
        expect(at()).toBeGreaterThanOrEqual(was);
        was = at();
      }
      finger.lifts();
      for (let ms = 0; ms < 60; ms += 2) {
        await card.settle(2);
        expect(at()).toBeGreaterThanOrEqual(was - 0.01);
        most = Math.max(most, at() - was);
        was = at();
      }
    }
    // Nor do they leap on.
    expect(most).toBeLessThan(40);
    expect(plays).not.toHaveBeenCalled();
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(4)]);
  });

  it('leaves the strip where it is laid for as long as they slide, whatever is drawn', async () => {
    const { card, track } = await onTheirWay();
    const grid = card.card.shadowRoot.querySelector('.grid-container') as HTMLElement;
    const laid = (): string => grid.style.getPropertyValue('margin-inline-start');
    const was = laid();
    const draws = vi.spyOn(card.card, 'render');
    for (let swipes = 0; swipes < 4; swipes += 1) {
      const finger = new Finger(card);
      await finger.goes(90, 3);
      finger.lifts();
      for (let frame = 0; frame < 4; frame += 1) {
        await card.settle(FRAME);
        expect(track._slide).not.toBeNull();
        expect(laid()).toBe(was);
      }
    }
    expect(draws).toHaveBeenCalled();
    await card.settle(DONE);
    expect(laid()).not.toBe(was);
    expect(seen(card)).toEqual([name(5)]);
  });

  it('bends their way no sooner than the page is heard to show it, and goes on the old one until then', async () => {
    const { card, track } = await onTheirWay();
    const again = async () => {
      const finger = new Finger(card);
      await finger.goes(60, 3);
      const { legs, by } = track._slide;
      const now = performance.now() - track._slide.began;
      finger.lifts();
      return { legs, by, now };
    };
    // On a page that draws every frame, within one.
    const quiet = await again();
    expect(track._slide.legs.at(-1).at - quiet.now).toBeLessThan(FRAME);
    await card.settle(3 * FRAME);
    expect(track._lag).toBeLessThan(FRAME);

    // A frame held up for 90 ms.
    track._lag = 90;
    const { legs, by, now } = await again();
    expect(track._slide.legs.at(-1).at).toBeCloseTo(now + 90, 0);
    for (const ms of [0, 30, 60, 89]) {
      expect(placeAt(track._slide.legs, now + ms)).toBeCloseTo(placeAt(legs, now + ms) + by, 3);
    }
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(3)]);
  });

  it('hears how long a busy page takes to show a slide, and a finger of it', async () => {
    const { card, track } = await onTheirWay();
    const waits: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) => waits.push(then));
    touch(card.area(), 'touchstart', [200, 300]);
    touch(card.area(), 'touchmove', [180, 300]);
    // All along, of which the page heard nothing for 80 ms.
    await vi.advanceTimersByTimeAsync(80);
    touch(card.area(), 'touchmove', [60, 300]);
    expect(track._lag).toBeCloseTo(80 - FRAME, 0);
    touch(card.area(), 'touchend', [60, 300]);
    for (let frame = 0; frame < 6; frame += 1) {
      await vi.advanceTimersByTimeAsync(45);
      for (const then of waits.splice(0)) then(performance.now());
    }
    expect(track._lag).toBeCloseTo(90 - 2 * FRAME, 0);
    vi.unstubAllGlobals();
  });

  it('goes on from where › had them go meanwhile', async () => {
    const card = await slid(ONE);
    const { _track: track } = card.card._gridRun;
    const at = (): number => track._base * track._step + track._shift;
    const finger = new Finger(card);
    await finger.goes(20, 2);
    card.card._gridRun.turn(1);
    await card.settle(40);
    const was = at();
    await finger.goes(1, 1);
    expect(at()).toBeGreaterThan(was);
    expect(at() - was).toBeLessThan(120);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(1)]);
  });

  it('takes them over from a wheel where that has them', async () => {
    const { card, track } = await onTheirWay();
    card.area().dispatchEvent(new WheelEvent('wheel', { deltaX: 20, cancelable: true }));
    const { by } = track._slide;
    const finger = new Finger(card);
    await finger.goes(10, 1);
    expect(track._slide.by).toBeCloseTo(by + SLOP + 10);
    finger.lifts();
    await card.settle(DONE);
  });

  it('plays nothing any more on what is no longer drawn', async () => {
    const { card, track } = await onTheirWay();
    const gone = document.createElement('div');
    card.card.shadowRoot.querySelector('.slides')!.append(gone);
    track._carry();
    expect(playsOn(gone)).toBe(1);
    gone.remove();
    track._carry();
    expect([playsOn(gone), gone.style.transform, track._slide.motions.has(gone)]).toEqual([
      0,
      '',
      false,
    ]);
    await card.settle(DONE);
  });

  it('leaves them on their way where it only rests on them, and the days after are drawn then', async () => {
    const { card, track } = await onTheirWay();
    touch(card.area(), 'touchstart');
    await card.settle(DONE);
    expect([track._slide, track._px, track.held]).toEqual([null, 0, true]);
    expect(seen(card)).toEqual([name(1)]);
    expect(card.card._pages.pageRequested).toBe(localKey(on(1)));
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(1)]);
    expect(card.block(name(2))).toBeDefined();
  });

  it.each([
    ['› again', 1, 3],
    ['‹', -1, 1],
  ])('turns on the way without a seam for %s', async (_, way, lands) => {
    const { card, track } = await onTheirWay();
    const at = (): number => track._base * track._step + track._shift;
    card.card._gridRun.turn(1);
    await card.settle(40);
    let was = at();
    card.card._gridRun.turn(way as -1 | 1);
    expect(at()).toBeCloseTo(was, 0);
    for (let ms = 0; ms < 300; ms += 1) {
      await card.settle(1);
      // As fast as it ever goes, and no faster.
      expect(Math.abs(at() - was)).toBeLessThan(12);
      was = at();
    }
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(lands)]);
  });

  it('has them go on as they went where it only taps them', async () => {
    const card = await slid(ONE);
    const { _track: track } = card.card._gridRun;
    const first = new Finger(card);
    await first.goes(80, 6);
    first.lifts();
    while (track.at < 0.7) await card.settle(1);
    expect(track.at).toBeLessThan(1 - SWIPE.dayShare);
    touch(card.area(), 'touchstart');
    touch(card.area(), 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(1)]);
  });
});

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
  it('goes on by one day for any swipe, however long or fast', async () => {
    const card = await slid(ONE);
    expect(seen(card)).toEqual([name(0)]);
    expect(await swipe(card, 280, 40)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(1)]);
    expect(await swipe(card, 290, 3)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(2)]);
    expect(await swipe(card, -200, 4)).toBeLessThanOrEqual(SOON);
    expect(seen(card)).toEqual([name(1)]);
  });

  it('goes back for a finger that barely moved it and stood, and on for one that moved it more', async () => {
    const card = await slid(ONE);
    for (const [by, to] of [
      [30, 0],
      [80, 1],
    ]) {
      const finger = new Finger(card);
      await finger.goes(by);
      await card.settle(200);
      finger.lifts();
      await card.settle(DONE);
      expect(seen(card)).toEqual([name(to)]);
    }
  });
});

describe('a finger another joined, or that was taken away', () => {
  it('turns no page, though it moved the days quickly', async () => {
    const card = await slid();
    const finger = new Finger(card);
    await finger.goes(60, 3);
    touch(card.area(), 'touchstart', [120, 300], 2);
    touch(card.area(), 'touchend', [120, 300], 2);
    finger.lifts();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(1));
    const other = new Finger(card);
    await other.goes(-60, 3);
    other.lifts('touchcancel');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
  });
});

describe('a working week', () => {
  /** Notes wherever the days are while one of those in view is not drawn. */
  const watch = (card: Mounted) => {
    const run = card.card._gridRun;
    const blank: number[] = [];
    return {
      blank,
      for: async (ms: number) => {
        for (let after = 0; after < ms; after += 4) {
          await card.settle(4);
          const { at } = run._track;
          const [from, until] = run._drawn ?? [0, 0];
          if (Math.floor(at) < from || Math.ceil(at) + run._count > until) blank.push(at);
        }
      },
    };
  };

  it('slides only over days that are drawn, for a fast swipe as for ›', async () => {
    const card = await slid(WORKING_WEEK);
    expect(seen(card)).toEqual(days(-1, 5));
    const view = watch(card);
    const finger = new Finger(card);
    await finger.goes(60, 3);
    finger.lifts();
    await view.for(DONE);
    expect(view.blank).toEqual([]);
    expect(seen(card)).toEqual(days(6, 5));
  });

  it('takes no slide still to be drawn under a finger that came down meanwhile', async () => {
    const card = await slid(WORKING_WEEK);
    const run = card.card._gridRun;
    const view = watch(card);
    const finger = new Finger(card);
    await finger.goes(60, 3);
    finger.lifts();
    // The days it waits for are drawn, and the finger comes down before they are on the screen.
    await card.settle(8);
    expect(run._due).not.toBeNull();
    const second = new Finger(card);
    // Whatever draws the card again meanwhile.
    card.card.requestUpdate();
    const held = run._track.at;
    await view.for(300);
    expect([run._track.glides, run._track.at]).toEqual([false, held]);
    second.lifts();
    await view.for(DONE);
    expect(view.blank).toEqual([]);
  });
});

/** A track on an area of its own, and fingers that touch it. */
function onTrack(isRtl = false, tells: Partial<GridTrackHost> = {}) {
  const area = document.createElement('div');
  area.innerHTML =
    '<div class="grid-container slides"><div class="grid-axis"></div><div class="grid-day-body"></div></div>';
  document.body.append(area);
  const speeds: number[] = [];
  const track = new GridTrack({
    moved: () => {},
    comes: () => {},
    rests: () => {},
    held: () => {},
    pressHeld: () => false,
    startOf: (day) => -100 * day,
    reach: () => [-1e3, 1e3],
    swiped: (from, _down, _at, speed) => {
      speeds.push(speed);
      return from;
    },
    slide: (day, ms, speed) => track.goTo(day, ms, speed),
    ...tells,
  });
  track.put(10);
  track.lay(area, 100, isRtl);
  const finger = (type: string, x: number) => touch(area, type, [x, 300]);
  return { area, track, speeds, finger };
}

describe('how fast a finger went', () => {
  it.each([false, true])(
    'is told by its last moments, onward above 0: right to left %s',
    async (isRtl) => {
      const { speeds, finger } = onTrack(isRtl);
      finger('touchstart', 300);
      // It stood a while first.
      await vi.advanceTimersByTimeAsync(500);
      for (const x of [280, 260, 240]) {
        await vi.advanceTimersByTimeAsync(FRAME);
        finger('touchmove', x);
      }
      finger('touchend', 240);
      expect(speeds).toHaveLength(1);
      expect(Math.abs(speeds[0])).toBeGreaterThan(0.9);
      expect(Math.sign(speeds[0])).toBe(isRtl ? -1 : 1);
    },
  );

  // A frame drawn up to half a frame before the finger is heard may be the one that hears it, so the one before
  // that tells. Each start is set by the page's frames, on either side of that.
  it.each([
    ['it went all along where the page drew nothing', true, 0, 6 * FRAME],
    ['it stood until then where the page drew on', false, 0, FRAME],
    ['and until the frame before, half a frame after one', false, FRAME / 2, 1.5 * FRAME],
    ['and until then, more than half a frame after one', false, FRAME / 2 + 1, FRAME],
  ])('after a silence: %s', async (_name, isBusy, after, took) => {
    const { speeds, finger } = onTrack();
    await vi.advanceTimersToNextFrame();
    await vi.advanceTimersByTimeAsync(after);
    if (isBusy) vi.stubGlobal('requestAnimationFrame', () => 0);
    finger('touchstart', 300);
    await vi.advanceTimersByTimeAsync(FRAME);
    finger('touchmove', 280);
    // Of which only where it came to is heard.
    await vi.advanceTimersByTimeAsync(6 * FRAME);
    finger('touchmove', 130);
    finger('touchend', 130);
    vi.unstubAllGlobals();
    expect(150 / speeds[0]).toBeCloseTo(took);
  });

  it('is none for one that stood before it lifted', async () => {
    const { speeds, finger } = onTrack();
    finger('touchstart', 300);
    await vi.advanceTimersByTimeAsync(FRAME);
    finger('touchmove', 240);
    await vi.advanceTimersByTimeAsync(LANDING.look + FRAME);
    finger('touchend', 240);
    expect(speeds).toEqual([0]);
  });
});

describe('on a card that is drawn scaled', () => {
  it.each([0.75, 1, 1.5])(
    'by %s the days go along to the pixel on the screen, and on as fast',
    async (scale) => {
      const { area, track, speeds, finger } = onTrack();
      vi.spyOn(area, 'offsetWidth', 'get').mockReturnValue(400);
      vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400 * scale, 600));
      finger('touchstart', 300);
      for (const x of [292, 272, 252, 232]) {
        await vi.advanceTimersByTimeAsync(FRAME);
        finger('touchmove', x);
      }
      // 60 px on the screen since it told which way it goes, of days 100 px wide as laid out.
      expect((track.at - 10) * 100 * scale).toBeCloseTo(60);
      finger('touchend', 232);
      // 20 px a frame on the screen.
      expect(speeds[0] * scale).toBeCloseTo(68 / (4 * FRAME), 1);
      track.leave();
    },
  );
});

describe('the days on their way', () => {
  it('go on from where they are as they get another width, and get there', async () => {
    const { area, track } = onTrack();
    track.goTo(20);
    await vi.advanceTimersByTimeAsync(5 * FRAME);
    const { at } = track;
    expect(at).toBeGreaterThan(10.5);
    expect(at).toBeLessThan(19.5);
    track.lay(area, 50);
    expect(track.at).toBeCloseTo(at);
    let least = track.at;
    for (let after = 0; after < LANDING.slide + 10 * FRAME; after += FRAME) {
      await vi.advanceTimersByTimeAsync(FRAME);
      least = Math.min(least, track.at);
    }
    expect(least).toBeGreaterThanOrEqual(at - 0.01);
    expect([track.at, track.glides]).toEqual([20, false]);
    track.leave();
  });

  it('set off at once, and do not wait for the page to draw again', async () => {
    const { area, track } = onTrack();
    const body = area.querySelector<HTMLElement>('.grid-day-body')!;
    track.goTo(11, 240, 1);
    await vi.advanceTimersByTimeAsync(FRAME / 2);
    expect(Math.abs(shiftOf(body))).toBeGreaterThan(2);
    expect(shiftOf(body)).toBeCloseTo(-(track.at - 10) * 100, 1);
    track.leave();
  });

  it.each([
    ['another width', 50, false],
    ['the other way round', 100, true],
    ['both', 150, true],
  ])('stay under a finger that has them on their way at %s', async (_, step, isRtl) => {
    const { area, track } = onTrack();
    const body = area.querySelector<HTMLElement>('.grid-day-body')!;
    track.goTo(11);
    await vi.advanceTimersByTimeAsync(4 * FRAME);
    touch(area, 'touchstart', [200, 300]);
    touch(area, 'touchmove', [170, 300]);
    const plays = vi.spyOn(body, 'animate');
    // So much of the day behind them, and 30 px to the left by the finger.
    const gone = (-shiftOf(body) - 30) / 100;
    expect(gone).toBeGreaterThan(0.05);
    track.lay(area, step, isRtl);
    expect(shiftOf(body)).toBeCloseTo((isRtl ? 1 : -1) * gone * step - 30, 1);
    touch(area, 'touchmove', [165, 300]);
    expect(shiftOf(body)).toBeCloseTo((isRtl ? 1 : -1) * gone * step - 35, 1);
    await vi.advanceTimersByTimeAsync(300);
    // There, and the finger's way from there.
    expect(shiftOf(body)).toBeCloseTo((isRtl ? 1 : -1) * step - 35, 1);
    expect(plays).not.toHaveBeenCalled();
    track.leave();
  });

  it('are there where the browser says nothing of their end', async () => {
    const rests = vi.fn();
    const { area, track } = onTrack(false, { rests });
    const { animate } = Element.prototype;
    Element.prototype.animate = () =>
      ({ currentTime: 0, finished: new Promise(() => {}), cancel() {} }) as unknown as Animation;
    track.goTo(11);
    Element.prototype.animate = animate;
    await vi.advanceTimersByTimeAsync(LANDING.slide + 300);
    expect(track.at).toBe(11);
    expect(rests).toHaveBeenCalledTimes(1);
    expect(area.querySelector<HTMLElement>('.grid-day-body')!.style.transform).toBe('');
  });

  it('are there at once for who wants less motion', () => {
    vi.spyOn(globalThis, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const comes = vi.fn();
    const { track } = onTrack(false, { comes });
    track.goTo(11);
    expect(track.at).toBe(11);
    expect(comes).toHaveBeenCalledWith(11);
  });
});

describe('the decision', () => {
  const page = (from: number, direction: -1 | 1) => from + 5 * direction;
  const swipe = { from: 10, down: 10, step: 100, count: 5, way: 1 } as const;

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

  it('counts what a finger moved them from where it came down, not from where they were going', () => {
    // Caught late on the way to 11, and let go of where it caught them.
    const caught = { ...swipe, count: 1, step: 300, from: 11, down: 10.83, at: 10.83 };
    expect(swipeTo({ ...caught, speed: 0 }, page)).toBe(11);
    expect(swipeTo({ ...caught, at: 10.6, speed: 0 }, page)).toBe(10);
  });

  it('slides for a moment, a little longer the farther', () => {
    expect(swipeMs(0)).toBe(SWIPE.base);
    expect(swipeMs(1)).toBe(260);
    expect(swipeMs(7)).toBeLessThanOrEqual(LANDING.most);
    expect(swipeMs(400)).toBe(LANDING.most);
  });
});
