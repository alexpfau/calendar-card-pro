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

type Axis = 'scrollTop' | 'scrollLeft';

/**
 * Scrolls a box, or puts it there at once for who wants less motion.
 *
 * @param box - The box
 * @param to - Where, asked again with every frame
 * @param ms - How long it takes
 * @param done - Hears that it is there
 * @param axis - Which way it scrolls
 * @returns Ends it where it is, unheard, and says where it put the box last
 */
export function glide(
  box: HTMLElement,
  to: () => number,
  ms: number,
  done: () => void,
  axis: Axis = 'scrollTop',
): () => number {
  const from = box[axis] - to();
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    box[axis] = to();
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
    box[axis] = to() + from * (1 - eased(part));
    last = box[axis];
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

/** What is waited for now: one wait a box and way hears all of a wheel's turns. */
const waiting = new WeakMap<HTMLElement, Set<Axis>>();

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
  const axes = waiting.get(box) ?? new Set();
  if (axes.has(axis)) return;
  waiting.set(box, axes.add(axis));
  let [left, said, seen] = [NOTCH, by, at];
  // What may be dropped: the first, or it and those that came in its frame.
  const dropped = [by];
  let isFirst = true;
  const ends = new AbortController();
  const { signal } = ends;
  signal.addEventListener('abort', () => axes.delete(axis));
  until?.addEventListener('abort', () => ends.abort(), { signal });
  const listens = { capture: true, passive: true, signal } as const;
  for (const type of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(type, () => ends.abort(), listens);
  }
  const heard = (next: Event): void => {
    if (next === ev) return;
    said += notchOf(box, next, axis);
    if (isFirst) dropped.push(said);
    left = NOTCH;
  };
  box.addEventListener('wheel', heard, listens);
  const look = (): void => {
    if (signal.aborted) return;
    isFirst = false;
    // One that scrolls smoothly is waited for until it stands.
    left = Math.abs(box[axis] - seen) < 1 ? left - 1 : NOTCH - 1;
    seen = box[axis];
    if (left > 0) {
      requestAnimationFrame(look);
      return;
    }
    ends.abort();
    const lost = dropped.find((each) => Math.abs(said - (seen - at) - each) < 1.5);
    if (lost !== undefined) box[axis] = seen + lost;
  };
  requestAnimationFrame(look);
}
