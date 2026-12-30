/**
 * Scrolls a box somewhere frame by frame. A browser's own smooth scroll can't be ended for good: Chromium
 * adds what is left of it to wherever the box is put next, another page's top included.
 */

import { prefersReducedMotion } from '../utils/media';

/** How steeply it begins, by the way it goes over the time it takes. */
export const STEEP = 3.5;

/** How tall a line is that a wheel says to scroll, in pixels. */
const LINE_PX = 16;

/** The curve by the part of the time that is over, close to `LANDING_CURVE`. */
const eased = (part: number): number => 1 - (1 - part) ** STEEP;

/**
 * A curve that sets off as fast as what it carries on, and comes to rest: by the part of the time that is
 * over, how much of the way is behind it. From a standstill it speeds up and slows down evenly; at three
 * times its average speed it slows down only, the steepest it may set off without going past its end.
 *
 * @param part - The part of the time that is over
 * @param pace - How fast it sets off, by its average speed, from 0 to 3
 */
export const carried = (part: number, pace: number): number => {
  const k = Math.max(0, Math.min(3, pace));
  return part * part * (3 - 2 * part) + k * part * (1 - part) ** 2;
};

/**
 * How fast a slide sets off that carries a movement on, by its average speed (`carried`).
 *
 * @param speed - How fast it moved, in pixels a millisecond, up or back below 0
 * @param away - How far it has to go, the same way round
 * @param ms - How long it takes
 * @returns 0 for one that went the other way or stood, at most 3
 */
export const paceOf = (speed: number, away: number, ms: number): number =>
  Math.abs(away) < 1
    ? 0
    : Math.max(0, Math.min(3, (speed * Math.sign(away) * ms) / Math.abs(away)));

/** `carried` for what slides by a transform. */
export const carriedCurve = (pace: number): string =>
  `cubic-bezier(0.3333, ${(Math.max(0, Math.min(3, pace)) / 3).toFixed(4)}, 0.6667, 1)`;

type Axis = 'scrollTop' | 'scrollLeft';

/**
 * Scrolls a box, or puts it there at once for who wants less motion.
 *
 * @param box - The box
 * @param to - Where, asked again with every frame
 * @param ms - How long it takes
 * @param done - Hears that it is there
 * @param axis - Which way it scrolls
 * @param pace - How fast it sets off, by its average speed (`carried`); none for the steep curve
 * @param wrote - Hears where it put the box, each time it does
 * @returns Ends it where it is, unheard, and says where it put the box last
 */
export function glide(
  box: HTMLElement,
  to: () => number,
  ms: number,
  done: () => void,
  axis: Axis = 'scrollTop',
  pace?: number,
  wrote?: (at: number) => void,
): () => number {
  const from = box[axis] - to();
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    box[axis] = to();
    wrote?.(box[axis]);
    let isEnded = false;
    // Not before whoever asked holds what ends it.
    queueMicrotask(() => {
      if (!isEnded) done();
    });
    return () => {
      isEnded = true;
      return box[axis];
    };
  }
  const start = performance.now();
  let frame = 0;
  let last = box[axis];
  const step = (): void => {
    const part = Math.min(1, (performance.now() - start) / ms);
    box[axis] = to() + from * (1 - (pace === undefined ? eased(part) : carried(part, pace)));
    last = box[axis];
    wrote?.(last);
    if (part < 1) frame = requestAnimationFrame(step);
    else done();
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    return last;
  };
}

/** For how many frames a wheel's own scroll is waited for. */
const NOTCH = 4;

/** A notch that may have been dropped. */
interface Notch {
  readonly ev: Event;
  /** Where the box was as it came, and by how much what came since should have scrolled it. */
  readonly at: number;
  said: number;
  /** What may be dropped, together: the notch, or it and those that came in its frame. */
  readonly may: number[];
  readonly frame: number;
}

/** What is waited for now, one wait a box and way. */
interface Wait {
  notches: Notch[];
  /** How many frames it goes on for, and how many it has. */
  left: number;
  frame: number;
}

const waits: Record<Axis, WeakMap<HTMLElement, Wait>> = {
  scrollTop: new WeakMap(),
  scrollLeft: new WeakMap(),
};

/**
 * How far a wheel says to scroll a box.
 *
 * @param box - The box
 * @param ev - What a hand did
 * @param axis - Which way it scrolls
 * @returns The pixels, 0 for anything but a wheel
 */
export function notchOf(box: HTMLElement, ev: Event | undefined, axis: Axis = 'scrollTop'): number {
  if (typeof WheelEvent === 'undefined' || !(ev instanceof WheelEvent)) return 0;
  const across = ev.deltaX || (ev.shiftKey ? ev.deltaY : 0);
  const unit = [1, LINE_PX, box.clientHeight][ev.deltaMode] ?? 1;
  return (axis === 'scrollTop' ? ev.deltaY : across) * unit;
}

/**
 * Scrolls a box by what a wheel said, where the browser doesn't: WebKit drops a notch in whose frame the
 * card scrolled the box itself. What is said in the frames after it does scroll, so that is counted
 * apart. A press or a finger ends the wait, as what they lead to has the box somewhere of its own.
 *
 * @param box - The box
 * @param ev - What a hand did
 * @param last - Where the card put it last, before that: moved by now, it has had the notch
 * @param axis - Which way it scrolls
 * @param until - Ends the wait, as the box is let go of
 */
export function keepNotch(
  box: HTMLElement,
  ev: Event | undefined,
  last: number,
  axis: Axis = 'scrollTop',
  until?: AbortSignal,
): void {
  const by = notchOf(box, ev, axis);
  const at = box[axis];
  if (by === 0 || typeof requestAnimationFrame !== 'function' || Math.abs(at - last) >= 1) return;
  const known = waits[axis].get(box);
  const wait: Wait = known ?? { notches: [], left: NOTCH, frame: 0 };
  // Heard of before, it is waited for from where the card has put the box since.
  const others = wait.notches.filter((each) => each.ev !== ev);
  wait.notches = [...others, { ev: ev!, at, said: by, may: [by], frame: wait.frame }];
  wait.left = NOTCH;
  if (known) return;

  waits[axis].set(box, wait);
  let seen = at;
  let next = 0;
  const ends = new AbortController();
  const { signal } = ends;
  signal.addEventListener('abort', () => {
    waits[axis].delete(box);
    cancelAnimationFrame(next);
  });
  until?.addEventListener('abort', () => ends.abort(), { signal });
  const listens = { capture: true, passive: true, signal } as const;
  for (const type of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(type, () => ends.abort(), listens);
  }
  const heard = (more: Event): void => {
    const on = notchOf(box, more, axis);
    for (const notch of wait.notches) {
      if (notch.ev === more) continue;
      notch.said += on;
      if (notch.frame === wait.frame) notch.may.push(notch.said);
    }
    wait.left = NOTCH;
  };
  box.addEventListener('wheel', heard, listens);
  const look = (): void => {
    wait.frame += 1;
    // One that scrolls smoothly is waited for until it stands.
    wait.left = Math.abs(box[axis] - seen) < 1 ? wait.left - 1 : NOTCH - 1;
    seen = box[axis];
    if (wait.left > 0) {
      next = requestAnimationFrame(look);
      return;
    }
    ends.abort();
    for (const { at: from, said, may } of wait.notches) {
      const lost = may.find((each) => Math.abs(said - (seen - from) - each) < 1.5);
      if (lost === undefined) continue;
      box[axis] = seen + lost;
      return;
    }
  };
  next = requestAnimationFrame(look);
}
