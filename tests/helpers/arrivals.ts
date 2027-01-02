import { onTestFinished } from 'vitest';

import { UI } from '../../src/config/constants';

/** Which way something is moved, and how far in all, on or up above 0. */
export function movedBy(frames: Keyframe[]): { axis?: string; by: number } {
  const at = (frame?: Keyframe) =>
    /translate([XY])\((-?[\d.]+)px\)/.exec(String(frame?.transform)) ?? [];
  const [first, last] = [at(frames[0]), at(frames[frames.length - 1])];
  const by = Number(first[2] ?? 0) - Number(last[2] ?? 0);
  return { axis: (first[1] ?? last[1]) as string | undefined, by: Math.round(by * 100) / 100 };
}

/** How something comes in, or goes, by its frames; null for one that moves and fades nothing. */
function wayOf(frames: Keyframe[]): string | null {
  const { axis, by } = movedBy(frames);
  if (!axis) return frames[0]?.opacity === UI.ARRIVAL_OPACITY ? 'in place' : null;
  if (by === 0) return null;
  const isBefore = by < 0;
  if (axis === 'X') return isBefore ? 'from left' : 'from right';
  return isBefore ? 'from above' : 'from below';
}

/**
 * Records what slides in on a card, which happy-dom animates nothing of, until the test ends.
 *
 * @param calm - Whether the viewer asks for less motion
 * @returns Takes what came in since it was last asked, each by its first class and how, as
 *   `content-container from above` or `month-days in place`
 */
export function recordArrivals(calm = false): () => string[] {
  let seen: string[] = [];
  const kept = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  const media = window.matchMedia.bind(window);
  window.matchMedia = (query: string) =>
    query.includes('prefers-reduced-motion')
      ? ({ matches: calm && query.includes('reduce') } as MediaQueryList)
      : media(query);
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, frames: Keyframe[], { duration }: KeyframeAnimationOptions = {}) {
      const way = wayOf(frames);
      if (way) seen.push(`${this.classList[0]} ${way}`);
      const motion = { onfinish: null as (() => void) | null, cancel: () => clearTimeout(over) };
      const over = setTimeout(() => motion.onfinish?.(), Number(duration ?? 0));
      return motion;
    },
  });
  onTestFinished(() => {
    window.matchMedia = media;
    if (kept) Object.defineProperty(Element.prototype, 'animate', kept);
    else Reflect.deleteProperty(Element.prototype, 'animate');
  });
  return () => {
    const taken = seen;
    seen = [];
    return taken;
  };
}

/**
 * Swipes a finger across the days, from one place to another and at one height.
 *
 * @param days - What it is on
 * @param from - Where it comes down
 * @param to - Where it lifts
 * @param other - Whether another one lifts right after the stroke turned the page
 */
export function swipeAcross(days: Element, from: number, to: number, other = false): void {
  const pointer = (type: string, clientX: number) =>
    days.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 5,
        pointerType: 'touch',
        isPrimary: true,
        bubbles: true,
        composed: true,
        cancelable: true,
        clientX,
        clientY: 200,
      }),
    );
  // A browser sends both for a finger, and what scrolls hears these.
  const touch = (type: string) => {
    const touches = [{ identifier: 5, target: days }];
    days.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, composed: true }), {
        changedTouches: touches,
        targetTouches: type === 'touchend' ? [] : touches,
        touches: type === 'touchend' ? [] : touches,
      }),
    );
  };
  pointer('pointerdown', from);
  touch('touchstart');
  for (const part of [0.25, 0.6, 1]) {
    pointer('pointermove', from + (to - from) * part);
    touch('touchmove');
    if (!other || part !== 0.6) continue;
    days.dispatchEvent(
      Object.assign(new Event('touchend', { bubbles: true, composed: true }), {
        changedTouches: [{ identifier: 6, target: days }],
        targetTouches: [{ identifier: 5, target: days }],
        touches: [{ identifier: 5, target: days }],
      }),
    );
  }
  pointer('pointerup', to);
  touch('touchend');
}
