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

/** Whether nothing moves: less motion is asked for, or the browser animates nothing. */
const staysStill = (element: HTMLElement): boolean =>
  typeof element.animate !== 'function' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** A motion with nothing else fading the same content: a pending page's CSS dim can outlive its class. */
function alone(element: HTMLElement, motion: Animation): Animation {
  motion.finished?.catch(() => undefined);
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

  const motion = element.animate(
    [
      {
        ...(offset && { transform: `translate${axis}(${offset}px)` }),
        opacity: UI.ARRIVAL_OPACITY,
      },
      { ...(offset && { transform: `translate${axis}(0)` }), opacity: 1 },
    ],
    { duration: TIMING.SWIPE_ARRIVAL, easing: 'ease-out' },
  );
  return alone(element, motion);
}

/**
 * Plays a step deeper into the card, or back out of it: what is drawn grows out of a point, as the card
 * at full size does, or settles down around one.
 *
 * @param element - What is drawn now
 * @param into - Whether the step is one deeper
 * @param at - The point, in the element's own pixels, or null for its middle
 * @returns The motion, or undefined where none plays
 */
export function step(
  element: HTMLElement,
  into: boolean,
  at: { readonly x: number; readonly y: number } | null,
): Animation | undefined {
  if (staysStill(element)) return undefined;
  const transformOrigin = at ? `${at.x}px ${at.y}px` : 'center';
  const motion = element.animate(
    [
      {
        transform: `scale(${into ? UI.STEP_INTO_SCALE : UI.STEP_OUT_SCALE})`,
        opacity: UI.ARRIVAL_OPACITY,
        transformOrigin,
      },
      { transform: 'scale(1)', opacity: 1, transformOrigin },
    ],
    {
      duration: TIMING.STEP,
      easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
      // WebKit can paint the first frame a moment before the start, which would show it at rest.
      fill: 'backwards',
    },
  );
  return alone(element, motion);
}

/** Plays a switch from its button's physical side or fades where there is no direction. */
export function arriveFrom(
  element: HTMLElement,
  side?: SwitchSide,
  axis?: SwitchAxis,
): Animation | undefined {
  return arrive(element, side ? side * UI.STEP_ARRIVAL_OFFSET : 0, axis);
}
