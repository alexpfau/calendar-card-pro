/**
 * Scrolls a box somewhere frame by frame. A browser's own smooth scroll can't be ended for good: Chromium
 * adds what is left of it to wherever the box is put next, another page's top included.
 */

import { prefersReducedMotion } from '../utils/media';

/** How steeply it begins, by the way it goes over the time it takes. */
export const STEEP = 3.5;

/** The curve by the part of the time that is over, close to `LANDING_CURVE`. */
const eased = (part: number): number => 1 - (1 - part) ** STEEP;

/**
 * Scrolls a box, or puts it there at once for who wants less motion.
 *
 * @param box - The box
 * @param to - Where, asked again with every frame
 * @param ms - How long it takes
 * @param done - Hears that it is there
 * @returns Ends it where it is, unheard
 */
export function glide(
  box: HTMLElement,
  to: () => number,
  ms: number,
  done: () => void,
): () => void {
  const from = box.scrollTop - to();
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    box.scrollTop = to();
    // Not before whoever asked holds what ends it.
    queueMicrotask(done);
    return () => undefined;
  }
  const start = performance.now();
  let frame = 0;
  const step = (): void => {
    const part = Math.min(1, (performance.now() - start) / ms);
    box.scrollTop = to() + from * (1 - eased(part));
    if (part < 1) frame = requestAnimationFrame(step);
    else done();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
