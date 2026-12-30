/**
 * Where a swipe leaves Grid's days, and how soon (backlog item 1061): decided as the finger lifts, not after
 * whatever the browser carries the movement on by. A slow swipe over a long way used to run on for seconds
 * on an iPad and come to rest days later; a single Day went on by as many days as a fling reached.
 *
 * The browser's own momentum is played here as an iPad's: it goes on after the finger, dying down slowly,
 * until the box can't be scrolled for a moment, which ends it for good.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  DONE,
  EACH_DAY,
  type Mounted,
  days,
  name,
  seen,
  slid,
  slidCards,
  touch,
} from './helpers/slid-card';
import { wholeDayCard } from './helpers/whole-day-card';
import { GridTrack } from '../src/rendering/grid-track';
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

/**
 * A finger goes so far across the days, quickly, and lifts before the area has scrolled at all, as in an
 * iPhone, which scrolls it after the finger has gone.
 */
async function sweep(card: Mounted, by: number, frames: number): Promise<void> {
  const area = card.area();
  const at = (type: string, clientX: number) =>
    area.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        touches: type === 'touchend' ? [] : [{ identifier: 1 }],
        changedTouches: [{ identifier: 1, target: area, clientX, clientY: 300 }],
      }),
    );
  at('touchstart', 300);
  for (let frame = 1; frame <= frames; frame += 1) {
    await card.settle(FRAME);
    at('touchmove', 300 - (by * frame) / frames);
  }
  at('touchend', 300 - by);
}

/** What a finger does in `stroke`: how far it goes down and across, and how far the days go along a frame. */
interface Stroke {
  readonly down: number;
  readonly across: number;
  readonly drift: number;
  /** Where it lifts, down and across, where that is not where it last went. */
  readonly lifts?: readonly [number, number];
  /** Whether the days go along only once it has lifted, as the browser carries the scroll on. */
  readonly late?: boolean;
}

/**
 * A finger goes so far down and across, while the area, which scrolls both ways as an iPad's does, takes
 * the days along by so many pixels a frame; it lifts while they still move, and the browser carries that on.
 */
async function stroke(card: Mounted, how: Stroke): Promise<boolean> {
  const { down, across, drift, lifts = [down, across], late = false } = how;
  let isHeld = false;
  const area = card.area();
  const frames = 6;
  const at = (type: string, y: number, x: number) =>
    area.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        touches: type === 'touchend' ? [] : [{ identifier: 1 }],
        changedTouches: [{ identifier: 1, target: area, clientX: 200 + x, clientY: 100 + y }],
      }),
    );
  at('touchstart', 0, 0);
  for (let frame = 1; frame <= frames; frame += 1) {
    if (!late) area.scrollLeft += drift;
    await card.settle(FRAME);
    at('touchmove', (down * frame) / frames, (across * frame) / frames);
  }
  at('touchend', ...lifts);
  let speed = drift / FRAME;
  for (let after = FRAME; after <= 2000; after += FRAME) {
    if (area.style.overflow === 'hidden') speed = 0;
    isHeld ||= area.style.overflow === 'hidden';
    area.scrollLeft += speed * FRAME;
    speed *= 0.998 ** FRAME;
    await card.settle(FRAME);
    isHeld ||= area.style.overflow === 'hidden';
  }
  await card.settle(DONE);
  return isHeld;
}

/** A finger goes straight down the page and lifts, the days not moving under it; nothing comes after. */
async function upright(card: Mounted): Promise<void> {
  const area = card.area();
  const at = (type: string, y: number) =>
    area.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        touches: type === 'touchend' ? [] : [{ identifier: 1 }],
        changedTouches: [{ identifier: 1, target: area, clientX: 200, clientY: 100 + y }],
      }),
    );
  at('touchstart', 0);
  for (let frame = 1; frame <= 6; frame += 1) {
    await card.settle(FRAME);
    at('touchmove', 40 * frame);
  }
  at('touchend', 240);
}

/** Lets so much time go by, a frame at a time, and says whether the days were kept from moving meanwhile. */
async function heldIn(card: Mounted, ms: number): Promise<boolean> {
  let isHeld = false;
  for (let after = 0; after < ms; after += 4) {
    isHeld ||= card.area().style.overflow === 'hidden';
    await card.settle(4);
  }
  return isHeld || card.area().style.overflow === 'hidden';
}

/** A finger comes down, moves or lifts where it is, with so many on the page after it. */
const contact = (area: HTMLElement, type: string, id: number, x: number, touches: number) =>
  area.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true }), {
      touches: Array.from({ length: touches }, (_, at) => ({ identifier: at + 1 })),
      changedTouches: [{ identifier: id, target: area, clientX: x, clientY: 300 }],
    }),
  );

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

  it('go on by what the finger did, where they had not moved yet as it lifted', async () => {
    const card = await slid();
    await sweep(card, 80, 3);
    expect(card.area().style.overflow).toBe('hidden');
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(3));
    // A tap is none.
    await sweep(card, 4, 1);
    await card.settle(DONE);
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

describe('a finger that went up or down', () => {
  it('leaves the days where they were, though they went a little way along with it', async () => {
    for (const isRtl of [false, true]) {
      const card = await wholeDayCard(EACH_DAY, {}, false);
      if (isRtl) card.card.style.direction = 'rtl';
      await card.settle(DONE);
      const inOrder = () => (isRtl ? seen(card, 10).reverse() : seen(card));
      const on = isRtl ? -1 : 1;
      expect(inOrder()).toEqual(days(0));
      // More down than across, as a slanted scroll of the hours is.
      await stroke(card, { down: 180, across: -60 * on, drift: 12 * on });
      expect(inOrder()).toEqual(days(0));
      // The same with more across than down is a swipe.
      await stroke(card, { down: 60, across: -180 * on, drift: 12 * on });
      expect(inOrder()).not.toEqual(days(0));
      expect(inOrder()[0]).not.toBe(name(-1));
      document.body.replaceChildren();
    }
  });

  it('leaves them where they were though they go along only once it lifted, and holds nothing back where none do', async () => {
    for (const isRtl of [false, true]) {
      const card = await wholeDayCard(EACH_DAY, {}, false);
      if (isRtl) card.card.style.direction = 'rtl';
      await card.settle(DONE);
      const inOrder = () => (isRtl ? seen(card, 10).reverse() : seen(card));
      const on = isRtl ? -1 : 1;
      await stroke(card, { down: 180, across: -60 * on, drift: 12 * on, late: true });
      expect(inOrder()).toEqual(days(0));
      // Straight up or down, nothing is held back from going on as it went.
      expect(await stroke(card, { down: 240, across: 0, drift: 0 })).toBe(false);
      expect(inOrder()).toEqual(days(0));
      document.body.replaceChildren();
    }
  });

  it('is told by where it lifted, though no move said it went there', async () => {
    const card = await slid();
    // Across as far as any move said, then down much farther as it lifted.
    await stroke(card, { down: 10, across: -40, drift: 12, lifts: [200, -40] });
    expect(seen(card)).toEqual(days(0));
  });
});

describe('a finger another joined, or that was taken away', () => {
  it('turns no page, though it moved the days quickly', async () => {
    for (const isTaken of [false, true]) {
      const card = await slid();
      const area = card.area();
      contact(area, 'touchstart', 1, 300, 1);
      if (!isTaken) contact(area, 'touchstart', 2, 100, 2);
      for (const by of [20, 20]) {
        area.scrollLeft += by;
        await card.settle(FRAME);
      }
      if (isTaken) contact(area, 'touchcancel', 1, 300, 0);
      else {
        contact(area, 'touchend', 1, 300, 1);
        contact(area, 'touchend', 2, 100, 0);
      }
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(0));
      document.body.replaceChildren();
    }
  });
});

describe('after a finger that went straight up or down', () => {
  it('lets a pixel the browser puts the days on go', async () => {
    const card = await slid();
    await upright(card);
    card.area().scrollLeft += 1;
    expect(await heldIn(card, DONE)).toBe(false);
    expect(seen(card)).toEqual(days(0));
  });

  it('takes the days on as › asked, though they move a little while the next ones are drawn', async () => {
    const card = await slid({
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      days_to_show: 5,
      time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
    });
    expect(seen(card)).toEqual(days(-1, 5));
    const run = card.card._gridRun;
    await upright(card);
    await card.settle(FRAME);
    expect(run.turn(1)).toBe(true);
    expect(run._due).not.toBeNull();
    // Heard of before the next ones are on the screen.
    card.area().scrollLeft += 3;
    card.area().dispatchEvent(new Event('scroll'));
    expect(run._due).not.toBeNull();
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(6, 5));
  });

  it('lets the days the card had on their way go on unbraked', async () => {
    const card = await slid();
    const run = card.card._gridRun;
    expect(run.turn(1)).toBe(true);
    await card.settle(80);
    expect(run._track.glides).toBe(true);
    await upright(card);
    expect(await heldIn(card, DONE)).toBe(false);
    expect(seen(card)).toEqual(days(3));
  });

  it('takes nothing back for a wheel that went on to scroll the days', async () => {
    const card = await slid();
    const area = card.area();
    await upright(card);
    // Two fingers on a trackpad, more down than across: the browser scrolls the days by what went across.
    area.dispatchEvent(
      new WheelEvent('wheel', { deltaX: 24, deltaY: 36, bubbles: true, cancelable: true }),
    );
    area.scrollLeft += 24;
    expect(await heldIn(card, DONE)).toBe(false);
  });
});

describe('a finger another joined, or that was taken away, before anything moved', () => {
  it('turns no page, though the days go on after it as quickly as a flick would take them', async () => {
    for (const how of ['joined', 'taken'] as const) {
      const card = await slid();
      const area = card.area();
      contact(area, 'touchstart', 1, 300, 1);
      if (how === 'joined') {
        contact(area, 'touchstart', 2, 100, 2);
        contact(area, 'touchend', 2, 100, 1);
        contact(area, 'touchend', 1, 300, 0);
      } else {
        // The first anything says of where it went is as it is taken away.
        await card.settle(FRAME);
        contact(area, 'touchcancel', 1, 120, 0);
      }
      let speed = 3;
      for (let after = 0; after < 1000; after += FRAME) {
        if (area.style.overflow === 'hidden') speed = 0;
        area.scrollLeft += speed * FRAME;
        speed *= 0.998 ** FRAME;
        await card.settle(FRAME);
      }
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(0));
      document.body.replaceChildren();
    }
  });
});

describe('a finger taken away before the days moved', () => {
  it('leaves them on their day, though the browser takes them on after it', async () => {
    const card = await slid();
    const area = card.area();
    contact(area, 'touchstart', 1, 300, 1);
    for (const x of [270, 240, 210]) {
      await card.settle(FRAME);
      contact(area, 'touchmove', 1, x, 1);
    }
    contact(area, 'touchcancel', 1, 210, 0);
    let speed = 1.5;
    for (let after = 0; after < 1000; after += FRAME) {
      if (area.style.overflow === 'hidden') speed = 0;
      area.scrollLeft += speed * FRAME;
      speed *= 0.998 ** FRAME;
      await card.settle(FRAME);
    }
    await card.settle(DONE);
    expect(seen(card)).toEqual(days(0));
  });
});

describe('a finger that comes down as the days are kept from moving on', () => {
  it('takes them on from where they are, as a browser puts them back at the start', async () => {
    for (const isRtl of [false, true]) {
      const card = await wholeDayCard(EACH_DAY, {}, false);
      if (isRtl) card.card.style.direction = 'rtl';
      await card.settle(DONE);
      const inOrder = () => (isRtl ? seen(card, 10).reverse() : seen(card));
      const on = isRtl ? -1 : 1;
      const area = card.area();
      // As an iPhone does, the days go back to the first of the track as they may be scrolled across again;
      // and as a browser does, though not this one, overflow is overflow-x and overflow-y together.
      const { style } = area;
      const remove = style.removeProperty.bind(style);
      const isHeld = () => style.overflow === 'hidden' || style.overflowX === 'hidden';
      style.removeProperty = (name: string) => {
        const wasHeld = isHeld();
        let was: string;
        if (name === 'overflow-x' && style.overflow === 'hidden') {
          was = remove('overflow');
          style.overflowY = 'hidden';
        } else was = remove(name);
        if (wasHeld && !isHeld()) area.scrollLeft = 0;
        return was;
      };
      await sweep(card, 80 * on, 3);
      expect(style.overflow).toBe('hidden');
      // A finger that lifts again before anything said where they went.
      const far = Math.abs(area.scrollLeft);
      touch(area, 'touchstart');
      await card.settle(FRAME);
      touch(area, 'touchend');
      // They never went back to the first of the track, which is years before.
      expect(Math.abs(area.scrollLeft)).toBeGreaterThan(far - 1000);
      await card.settle(DONE);
      // Where the finger caught them, between where they set off and where they were going.
      expect([days(0), days(1), days(2), days(3)]).toContainEqual(inOrder());
      document.body.replaceChildren();
    }
  });
});

describe('a finger that stood before it went on', () => {
  it('turns a page for a quick flick, whether the days are heard to move before it lifts or after', async () => {
    for (const isHeardLate of [false, true]) {
      const card = await slid();
      const area = card.area();
      touch(area, 'touchstart');
      await card.settle(200);
      area.scrollLeft += 40;
      if (!isHeardLate) await card.settle(FRAME);
      touch(area, 'touchend');
      await card.settle(DONE);
      expect(seen(card)).toEqual(days(3));
      document.body.replaceChildren();
    }
  });
});

describe('a working week', () => {
  it('slides only over days that are drawn, for a fast swipe as for ›', async () => {
    const card = await slid({
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      days_to_show: 5,
      time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
    });
    expect(seen(card)).toEqual(days(-1, 5));
    const run = card.card._gridRun;
    const blank: number[] = [];
    const area = card.area();
    const look = () => {
      const { at } = run._track;
      const [from, until] = run._drawn ?? [0, 0];
      if (Math.floor(at) < from || Math.ceil(at) + run._count > until) blank.push(at);
    };
    touch(area, 'touchstart');
    for (let frame = 0; frame < 3; frame += 1) {
      area.scrollLeft += 20;
      await card.settle(FRAME);
      look();
    }
    touch(area, 'touchend');
    for (let after = 0; after < DONE; after += 4) {
      await card.settle(4);
      look();
    }
    expect(blank).toEqual([]);
    expect(seen(card)).toEqual(days(6, 5));
  });
});

describe('a working week', () => {
  it('takes no slide still to be drawn under a finger that came down meanwhile', async () => {
    const card = await slid({
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      days_to_show: 5,
      time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
    });
    const run = card.card._gridRun;
    const area = card.area();
    const blank: number[] = [];
    const look = () => {
      const { at } = run._track;
      const [from, until] = run._drawn ?? [0, 0];
      if (Math.floor(at) < from || Math.ceil(at) + run._count > until) blank.push(at);
    };
    touch(area, 'touchstart');
    for (let frame = 0; frame < 3; frame += 1) {
      area.scrollLeft += 20;
      await card.settle(FRAME);
    }
    touch(area, 'touchend');
    // The days it waits for are drawn, and the finger comes down before they are on the screen.
    await card.settle(8);
    expect(run._due).not.toBeNull();
    touch(area, 'touchstart');
    // Whatever draws the card again meanwhile.
    card.card.requestUpdate();
    const held = run._track.at;
    for (let after = 0; after < 300; after += 4) {
      await card.settle(4);
      look();
    }
    expect([run._track.glides, run._track.at]).toEqual([false, held]);
    touch(area, 'touchend');
    for (let after = 0; after < DONE; after += 4) {
      await card.settle(4);
      look();
    }
    expect(blank).toEqual([]);
  });
});

/** A track on an area of its own, what it decides as a finger lifts, and fingers that touch it. */
function onTrack(isRtl = false) {
  const area = document.createElement('div');
  document.body.append(area);
  let left = 0;
  Object.defineProperty(area, 'scrollLeft', {
    get: () => left,
    set: (to: number) => (left = to),
  });
  const speeds: number[] = [];
  const track = new GridTrack({
    moved: () => {},
    held: () => {},
    swiped: (from, _down, _at, speed) => {
      speeds.push(speed);
      return from;
    },
    slide: () => {},
  });
  track.lay(area, 100, isRtl);
  track.put(10);
  const finger = (type: string, id: number, x: number, y: number, touches = 1) =>
    area.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        touches: Array.from({ length: touches }, (_, at) => ({ identifier: at + 1 })),
        changedTouches: [{ identifier: id, target: area, clientX: x, clientY: y }],
      }),
    );
  return { area, track, speeds, finger };
}

describe('a track that gets another width after a finger went up or down', () => {
  it('reads what moves the days from where they are at it', async () => {
    const area = document.createElement('div');
    document.body.append(area);
    let left = 0;
    Object.defineProperty(area, 'scrollLeft', {
      get: () => left,
      set: (to: number) => (left = to),
    });
    const track: GridTrack = new GridTrack({
      moved: () => {},
      held: () => {},
      swiped: (from) => from,
      slide: (day, ms, speed) => track.goTo(day, ms, speed),
    });
    track.lay(area, 100);
    track.put(10);
    const finger = (type: string, y: number) =>
      area.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), {
          touches: type === 'touchend' ? [] : [{ identifier: 1 }],
          changedTouches: [{ identifier: 1, target: area, clientX: 300, clientY: y }],
        }),
      );
    finger('touchstart', 300);
    for (let frame = 1; frame <= 6; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      finger('touchmove', 300 - 30 * frame);
    }
    finger('touchend', 120);
    track.lay(area, 50);
    area.scrollLeft += 1;
    area.dispatchEvent(new Event('scroll'));
    expect([area.style.overflow, track.goal]).toEqual(['', 10]);
    track.leave();
  });
});

/**
 * A track whose host sets a hand's slide off only once it is asked to, as the card does once the days on
 * its way are drawn; a finger that goes straight up the page, the days moving by so much under it as it does.
 */
function waitingTrack(width = 100, isAtOnce = false) {
  const area = document.createElement('div');
  document.body.append(area);
  let left = 0;
  Object.defineProperty(area, 'scrollLeft', {
    get: () => left,
    set: (to: number) => (left = to),
  });
  let due: (() => void) | null = null;
  const track: GridTrack = new GridTrack({
    moved: () => {},
    held: () => {},
    swiped: (from) => from,
    slide: (day, ms, speed) => {
      due = () => track.goTo(day, ms, speed);
      if (isAtOnce) setOff();
    },
  });
  track.lay(area, width);
  track.put(10);
  const finger = (type: string, y: number) =>
    area.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        touches: type === 'touchend' ? [] : [{ identifier: 1 }],
        changedTouches: [{ identifier: 1, target: area, clientX: 300, clientY: y }],
      }),
    );
  const upright = async (by = 0): Promise<void> => {
    finger('touchstart', 300);
    for (let frame = 1; frame <= 6; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      if (frame === 6) left += by;
      finger('touchmove', 300 - 30 * frame);
    }
    finger('touchend', 120);
  };
  const setOff = (): boolean => {
    const go = due;
    due = null;
    go?.();
    return go !== null;
  };
  /** The browser moves the days by so much, and says so. */
  const step = (by: number): void => {
    left += by;
    area.dispatchEvent(new Event('scroll'));
  };
  return { area, track, upright, setOff, step, left: () => left };
}

describe('a finger that went up or down as the card had the days on their way', () => {
  it('has the browser moving them ended, while their slide waits to be drawn and once it sets off', async () => {
    for (const isDrawn of [false, true]) {
      const { area, track, upright, setOff, step, left } = waitingTrack();
      track.goTo(11, 400);
      await vi.advanceTimersByTimeAsync(2 * FRAME);
      await upright();
      expect(track.goal).toBe(11);
      if (isDrawn) {
        expect(setOff()).toBe(true);
        await vi.advanceTimersByTimeAsync(FRAME);
        expect(track.glides).toBe(true);
      }
      step(50);
      expect(area.style.overflow).toBe('hidden');
      for (let after = 0; after < 1000; after += FRAME) {
        setOff();
        await vi.advanceTimersByTimeAsync(FRAME);
      }
      expect([track.goal, left()]).toEqual([11, 1100]);
      track.leave();
    }
  });
});

describe('a finger that went up or down while the browser put the days on a whole pixel', () => {
  it('keeps nothing from moving on', async () => {
    // A width a pixel is a whole part of, so that one is read as exactly that.
    const { area, track, upright, setOff } = waitingTrack(128);
    let isHeld = false;
    await upright(1);
    for (let after = 0; after < 500; after += FRAME) {
      isHeld ||= area.style.overflow === 'hidden';
      setOff();
      await vi.advanceTimersByTimeAsync(FRAME);
    }
    expect([isHeld, track.goal]).toEqual([false, 10]);
    track.leave();
  });

  it('reads the browser from where the days are at another width, not where they were at the last', async () => {
    const { area, track, upright, step } = waitingTrack(100, true);
    await upright();
    // At this width the day stands at 333.45 px, which the area puts at 333.
    track.lay(area, 33.345);
    step(-1.6);
    expect([area.style.overflow, track.goal]).toEqual(['', 10]);
    track.leave();
  });
});

describe('a finger on the days', () => {
  it('swipes them only where it went across them, not up or down the page', async () => {
    for (const isRtl of [false, true]) {
      const { track, speeds, finger, area } = onTrack(isRtl);
      // The browser scrolls the page for a finger that goes more down than across.
      finger('touchstart', 1, 300, 300);
      for (let frame = 1; frame <= 6; frame += 1) {
        await vi.advanceTimersByTimeAsync(FRAME);
        finger('touchmove', 1, 300 + 10 * frame, 300 - 30 * frame);
      }
      finger('touchend', 1, 360, 120, 0);
      expect([speeds, area.style.overflow]).toEqual([[], '']);
      // One that goes more across than down is a swipe, though the days had not moved yet.
      finger('touchstart', 1, 300, 300);
      for (let frame = 1; frame <= 6; frame += 1) {
        await vi.advanceTimersByTimeAsync(FRAME);
        finger('touchmove', 1, 300 - 30 * frame, 300 + 10 * frame);
      }
      finger('touchend', 1, 120, 360, 0);
      expect(speeds).toHaveLength(1);
      expect(speeds[0] * (isRtl ? -1 : 1)).toBeCloseTo(30 / FRAME);
      track.leave();
    }
  });

  it('swipes the way a finger went over all, though it turned back a little as it lifted', async () => {
    for (const isRtl of [false, true]) {
      const { track, speeds, finger, area } = onTrack(isRtl);
      const on = isRtl ? -1 : 1;
      // A finger the days are heard to move under, though where it went comes too late to count.
      finger('touchstart', 1, 300, 300);
      for (const by of [18, 18, 18, 18, -4]) {
        await vi.advanceTimersByTimeAsync(FRAME);
        area.scrollLeft += on * by;
        area.dispatchEvent(new Event('scroll'));
      }
      finger('touchend', 1, 300, 300, 0);
      expect(speeds).toHaveLength(1);
      expect(speeds[0]).toBeCloseTo(68 / (5 * FRAME));
      track.leave();
    }
  });

  it('swipes nothing for one another finger joined, or that was taken from the page', async () => {
    const { track, speeds, finger } = onTrack();
    finger('touchstart', 1, 300, 300);
    for (let frame = 1; frame <= 3; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      finger('touchmove', 1, 300 - 30 * frame, 300);
    }
    finger('touchstart', 2, 100, 300, 2);
    finger('touchend', 1, 210, 300, 1);
    await vi.advanceTimersByTimeAsync(FRAME);
    finger('touchend', 2, 100, 300, 0);
    expect(speeds).toEqual([]);
    finger('touchstart', 1, 300, 300);
    for (let frame = 1; frame <= 3; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      finger('touchmove', 1, 300 - 30 * frame, 300);
    }
    finger('touchcancel', 1, 210, 300, 0);
    expect(speeds).toEqual([]);
    track.leave();
  });

  it('takes the speed of a flick from where it set off, though the finger stood a while before', async () => {
    const { track, speeds, finger } = onTrack();
    finger('touchstart', 1, 300, 300);
    await vi.advanceTimersByTimeAsync(200);
    for (let frame = 1; frame <= 3; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      finger('touchmove', 1, 300 - 24 * frame, 300);
    }
    finger('touchend', 1, 228, 300, 0);
    expect(speeds).toHaveLength(1);
    expect(speeds[0]).toBeCloseTo(1.5);
    track.leave();
  });

  it('reads what it did at the width the days have, as they get another under it', async () => {
    const { area, track, speeds, finger } = onTrack();
    finger('touchstart', 1, 300, 300);
    for (let frame = 1; frame <= 2; frame += 1) {
      await vi.advanceTimersByTimeAsync(FRAME);
      area.scrollLeft += 10;
      area.dispatchEvent(new Event('scroll'));
    }
    track.lay(area, 50);
    finger('touchend', 1, 300, 300, 0);
    expect(speeds).toHaveLength(1);
    expect(speeds[0]).toBeGreaterThanOrEqual(0);
    track.leave();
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

  it('goes on by one day for a flick it had not moved for yet, either way', async () => {
    const card = await slid(day);
    await sweep(card, 90, 3);
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(1)]);
    await sweep(card, -90, 3);
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(0)]);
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

  it('goes on as it went for a finger that only taps it late in its slide', async () => {
    const card = await slid(day);
    const area = card.area();
    const { _track: track } = card.card._gridRun;
    const start = track.at;
    touch(area, 'touchstart');
    for (let frame = 0; frame < 6; frame += 1) {
      area.scrollLeft += 80 / 6;
      await card.settle(FRAME);
    }
    touch(area, 'touchend');
    // Late in it, though not as late as a finger that moved it back from there a little would leave it.
    while (track.at - start < 0.7) await card.settle(1);
    expect(track.at - start).toBeLessThan(1 - SWIPE.dayShare);
    touch(area, 'touchstart');
    touch(area, 'touchend');
    await card.settle(DONE);
    expect(seen(card)).toEqual([name(1)]);
  });
});

describe('the days on their way', () => {
  it('go on from where they are as they get another width, and get there', async () => {
    const area = document.createElement('div');
    let left = 0;
    Object.defineProperty(area, 'scrollLeft', {
      get: () => left,
      set: (to: number) => (left = to),
    });
    const track = new GridTrack({
      moved: () => {},
      held: () => {},
      swiped: () => 0,
      slide: () => {},
    });
    track.lay(area, 100);
    track.put(10);
    track.goTo(20);
    await vi.advanceTimersByTimeAsync(3 * FRAME);
    const at = track.at;
    expect(at).toBeGreaterThan(10.5);
    expect(at).toBeLessThan(19.5);
    track.lay(area, 50);
    expect(track.at).toBeCloseTo(at, 0);
    let least = track.at;
    for (let after = 0; after < LANDING.slide + 10 * FRAME; after += FRAME) {
      await vi.advanceTimersByTimeAsync(FRAME);
      least = Math.min(least, track.at);
    }
    expect(least).toBeGreaterThan(at - 0.5);
    expect([track.at, left]).toEqual([20, 1000]);
    track.leave();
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
