import { TIMING, UI } from '../config/constants';

export type SwitchSide = -1 | 1;
export type SwitchAxis = 'X' | 'Y';

/** Returns the physical side of the destination in a horizontal group, including in RTL. */
export function switchSide(from: Element | null, to: Element | null): SwitchSide | undefined {
  const group = from?.parentElement;
  if (!from || !to || from === to || !group || group !== to.parentElement) return undefined;
  const after = !!(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING);
  return after !== (getComputedStyle(group).direction === 'rtl') ? 1 : -1;
}

const wantsLess = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Whether nothing moves: less motion is asked for, or the browser animates nothing. */
const staysStill = (element: HTMLElement): boolean =>
  typeof element.animate !== 'function' || wantsLess();

/**
 * Holds a motion at its first frame until that frame has been painted, and counts from there.
 *
 * In WebKit a motion's clock runs while the view it moves is still laid out and painted. A month beside
 * the to-do lists takes 130 ms for that, so it was seen for 6 frames of its 14, and on a slower page
 * for none. The second frame starts the clock, at most one frame in: what lies between the two is what
 * the first took.
 *
 * Where what it leads to is still on its way, as a month's page may be, the first frame is held for that
 * too, but no longer than `FIRST_FRAME_WAIT`: then it plays over what is there.
 *
 * @param motion - A motion just made
 * @param isReady - Whether what it leads to is there; always, where left out
 */
export function fromFirstFrame(motion: Animation, isReady?: () => boolean): void {
  if (typeof motion.pause !== 'function' || document.hidden) return;
  motion.pause();
  let first: number | null = null;
  /** Whether what it leads to was still on its way at the last frame, and whether that waited long enough. */
  let isEarly = false;
  let isOver = false;
  let late: ReturnType<typeof setTimeout> | undefined;
  const now = () => document.timeline?.currentTime as number | null | undefined;
  /** Whether it is still to start: canceled meanwhile, it stays so, and a frame asked for does nothing. */
  const waits = () => motion.playState === 'paused';
  const rest = () => {
    if (late !== undefined) clearTimeout(late);
    late = undefined;
  };
  const start = () => {
    const wasEarly = isEarly;
    isEarly = !isOver && isReady?.() === false;
    // The first frame that has it is the one to count from.
    if (waits() && !isOver && (isEarly || wasEarly)) {
      first = now() ?? null;
      requestAnimationFrame(start);
      return;
    }
    rest();
    if (!waits()) return;
    const at = now();
    // Less motion may have been asked for since.
    if (wantsLess()) motion.finish();
    else if (first === null || typeof at !== 'number') motion.play();
    else motion.startTime = Math.max(first, at - TIMING.FRAME);
  };
  const startAnyway = () => {
    isOver = true;
    start();
  };
  // A page that gets no frame, as in a window that is covered, must not keep a view half faded. Asked
  // twice, since a page that was only busy that long gets its frame in between.
  late = setTimeout(() => {
    if (isEarly) startAnyway();
    else late = setTimeout(startAnyway, TIMING.FIRST_FRAME_WAIT);
  }, TIMING.FIRST_FRAME_WAIT);
  requestAnimationFrame(() => {
    if (!waits()) return;
    first = now() ?? null;
    requestAnimationFrame(start);
  });
  motion.finished?.then(rest, rest);
}

/**
 * Begins a motion from its first painted frame, with nothing else fading the same content: a pending
 * page's CSS dim can outlive its class.
 */
function begin(
  element: HTMLElement,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
  isReady?: () => boolean,
): Animation {
  // WebKit can paint a frame a moment before the start, which would show the view at rest.
  const motion = element.animate(frames, { ...options, fill: 'backwards' });
  motion.finished?.catch(() => undefined);
  fromFirstFrame(motion, isReady);
  for (const running of element.getAnimations?.() ?? []) {
    if ((running as Partial<CSSTransition>).transitionProperty === 'opacity') running.cancel();
  }
  return motion;
}

/** Plays the new content as one block. Offsets are physical; zero fades in place. */
export function arrive(
  element: HTMLElement,
  offset = 0,
  axis: SwitchAxis = 'X',
): Animation | undefined {
  if (staysStill(element)) return undefined;

  return begin(
    element,
    [
      {
        ...(offset && { transform: `translate${axis}(${offset}px)` }),
        opacity: UI.ARRIVAL_OPACITY,
      },
      { ...(offset && { transform: `translate${axis}(0)` }), opacity: 1 },
    ],
    { duration: TIMING.SWIPE_ARRIVAL, easing: 'ease-out' },
  );
}

/**
 * Plays a step deeper into the card, or back out of it: what is drawn grows out of a point, as the card
 * at full size does, or settles down around one.
 *
 * @param element - What is drawn now
 * @param into - Whether the step is one deeper
 * @param at - The point, in the element's own pixels, or null for its middle
 * @param isReady - Whether what is drawn is what it leads to (`fromFirstFrame`)
 * @returns The motion, or undefined where none plays
 */
export function step(
  element: HTMLElement,
  into: boolean,
  at: { readonly x: number; readonly y: number } | null,
  isReady?: () => boolean,
): Animation | undefined {
  if (staysStill(element)) return undefined;
  const transformOrigin = at ? `${at.x}px ${at.y}px` : 'center';
  return begin(
    element,
    [
      {
        transform: `scale(${into ? UI.STEP_INTO_SCALE : UI.STEP_OUT_SCALE})`,
        opacity: UI.ARRIVAL_OPACITY,
        transformOrigin,
      },
      { transform: 'scale(1)', opacity: 1, transformOrigin },
    ],
    { duration: TIMING.STEP, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
    isReady,
  );
}

/** Plays a switch from its button's physical side or fades where there is no direction. */
export function arriveFrom(
  element: HTMLElement,
  side?: SwitchSide,
  axis?: SwitchAxis,
): Animation | undefined {
  return arrive(element, side ? side * UI.STEP_ARRIVAL_OFFSET : 0, axis);
}
