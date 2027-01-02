/**
 * Stands in for the browser's own motions, which happy-dom has none of: each runs by the page's clock, ends
 * with it, and can be asked where it has its element by now.
 */
import { afterEach, beforeEach } from 'vitest';

/** What a motion is given: where it has its element at each part of its time, and how it goes on from there. */
interface Played {
  frames: ReadonlyArray<Keyframe>;
  readonly easing: string;
  readonly motion: { currentTime: number | null; readonly ms: number };
}

const played = new WeakMap<Element, Played[]>();

const xOf = (transform: unknown): number =>
  Number(/translateX\((-?[\d.]+(?:e-?\d+)?)px\)/.exec(String(transform ?? ''))?.[1] ?? 0);

/** How far along a curve is whose handles are a third of the time in, as all of Grid's are. */
const along = (easing: string, part: number): number => {
  const [, one, two] = (/0\.3333, (-?[\d.]+), 0\.6667, (-?[\d.]+)/.exec(easing) ?? []).map(Number);
  if (one === undefined) return part;
  const left = 1 - part;
  return 3 * left * left * part * one + 3 * left * part * part * two + part ** 3;
};

/** How far a transform has an element shifted to the side on screen, in pixels: by what plays on it, or its style. */
export const shiftOf = (element: HTMLElement): number => {
  const now = (played.get(element) ?? []).filter(
    ({ frames, motion }) =>
      motion.currentTime !== null && Array.isArray(frames) && 'transform' in frames[0],
  );
  const last = now[now.length - 1];
  if (!last) return xOf(element.style.transform);
  const { frames, motion } = last;
  const part = Math.max(0, Math.min(1, motion.currentTime! / motion.ms));
  const offset = (at: number): number => Number(frames[at].offset ?? at / (frames.length - 1));
  const begun = frames.slice(0, -1).filter((_, each) => offset(each) <= part).length;
  const at = Math.max(0, begun - 1);
  const [from, to] = [frames[at], frames[at + 1]].map(({ transform }) => xOf(transform));
  const into = (part - offset(at)) / (offset(at + 1) - offset(at) || 1);
  return from + (to - from) * along(String(frames[at].easing ?? last.easing), into);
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
      let ms = Number(duration);
      // Without a time of its own it stands for a frame of the page's, as in Safari on a phone.
      let began = performance.now() + 16;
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
        get ms() {
          return ms;
        },
        effect: {
          setKeyframes: (to: Keyframe[]) => void (own.frames = to),
          updateTiming: ({ duration: to }: EffectTiming) => {
            ms = Number(to);
            if (state === 'running') wait();
          },
        },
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
      const own: Played = { frames: frames as Keyframe[], easing, motion };
      const all = (played.get(this) ?? []).filter((each) => each.motion.currentTime !== null);
      played.set(this, [...all, own]);
      return motion as unknown as Animation;
    };
  });
  afterEach(() => {
    if (had) Element.prototype.animate = had;
    else delete (Element.prototype as Partial<Element>).animate;
  });
}
