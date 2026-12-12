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

/** Plays the new content as one block. Offsets are physical; zero fades in place. */
export function arrive(
  element: HTMLElement,
  offset = 0,
  axis: SwitchAxis = 'X',
): Animation | undefined {
  if (
    typeof element.animate !== 'function' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return undefined;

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
  motion.finished?.catch(() => undefined);
  // A pending page's CSS dim can outlive its class under this animation.
  for (const running of element.getAnimations?.() ?? []) {
    if ((running as Partial<CSSTransition>).transitionProperty === 'opacity') running.cancel();
  }
  return motion;
}

/** Plays a switch from its button's physical side or fades where there is no direction. */
export function arriveFrom(
  element: HTMLElement,
  side?: SwitchSide,
  axis?: SwitchAxis,
): Animation | undefined {
  return arrive(element, side ? side * UI.STEP_ARRIVAL_OFFSET : 0, axis);
}
