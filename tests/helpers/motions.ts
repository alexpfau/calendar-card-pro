/**
 * Stands in for the browser's own motions, which happy-dom has none of: each runs by the page's clock, ends
 * with it, and can be asked where it has its element by now.
 */
import { afterEach, beforeEach } from 'vitest';

import { carried } from '../../src/rendering/glide';

interface Played {
  readonly frames: ReadonlyArray<Keyframe>;
  readonly pace: number;
  readonly motion: { currentTime: number | null; readonly ms: number };
}

const played = new WeakMap<Element, Played[]>();

const xOf = (transform: unknown): number =>
  Number(/translateX\((-?[\d.]+(?:e-?\d+)?)px\)/.exec(String(transform ?? ''))?.[1] ?? 0);

/** How far a transform has an element shifted to the side on screen, in pixels: by what plays on it, or its style. */
export const shiftOf = (element: HTMLElement): number => {
  const now = (played.get(element) ?? []).filter(
    ({ frames, motion }) =>
      motion.currentTime !== null && Array.isArray(frames) && 'transform' in frames[0],
  );
  const last = now[now.length - 1];
  if (!last) return xOf(element.style.transform);
  const [from, to] = last.frames.map(({ transform }) => xOf(transform));
  const part = Math.max(0, Math.min(1, last.motion.currentTime! / last.motion.ms));
  return from + (to - from) * carried(part, last.pace);
};

/** What plays on an element now. */
export const playsOn = (element: Element): number =>
  (played.get(element) ?? []).filter(({ motion }) => motion.currentTime !== null).length;

/** Has every test of a file play motions. */
export function withMotions(): void {
  const had = Element.prototype.animate;
  beforeEach(() => {
    Element.prototype.animate = function (this: Element, frames, options) {
      const { duration, easing = '' } = options as KeyframeAnimationOptions;
      const ms = Number(duration);
      let began = performance.now();
      let state: 'running' | 'finished' | 'idle' = 'running';
      let end: () => void = () => undefined;
      let fail: (why: Error) => void = () => undefined;
      const finished = new Promise<void>((then, not) => ([end, fail] = [then, not]));
      finished.catch(() => undefined);
      let over: ReturnType<typeof setTimeout>;
      const wait = (): void => {
        clearTimeout(over);
        over = setTimeout(
          () => {
            state = 'finished';
            end();
            motion.onfinish?.();
          },
          Math.max(0, began + ms - performance.now()),
        );
      };
      const motion = {
        ms,
        finished,
        onfinish: undefined as (() => void) | undefined,
        get playState() {
          return state;
        },
        get currentTime() {
          return state === 'running' ? performance.now() - began : null;
        },
        get startTime() {
          return state === 'running' ? began : null;
        },
        set startTime(to: number | null) {
          began = Number(to);
          wait();
        },
        set currentTime(to: number | null) {
          began = performance.now() - Number(to);
          wait();
        },
        cancel() {
          if (state !== 'running') return;
          state = 'idle';
          clearTimeout(over);
          fail(new Error('canceled'));
        },
      };
      wait();
      const pace = 3 * Number(/0\.3333, ([\d.]+)/.exec(easing)?.[1] ?? 0);
      const all = (played.get(this) ?? []).filter((each) => each.motion.currentTime !== null);
      played.set(this, [...all, { frames: frames as Keyframe[], pace, motion }]);
      return motion as unknown as Animation;
    };
  });
  afterEach(() => {
    if (had) Element.prototype.animate = had;
    else delete (Element.prototype as Partial<Element>).animate;
  });
}
