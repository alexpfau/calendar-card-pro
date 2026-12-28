/** Media queries as the card asks them, where a browser may not answer. */

/** Whether the person asked for less motion, which turns a swipe's nudge and arrival off. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

/**
 * Whether a media query matches now, for `screen` visibility conditions; false where the
 * browser cannot say, as Home Assistant's own check comes out when it cannot.
 *
 * @param query - The media query
 * @returns True when it matches
 */
export function mediaMatches(query: string): boolean {
  try {
    return window.matchMedia?.(query)?.matches ?? false;
  } catch {
    return false;
  }
}

/** Under how many pixels the shorter side of a screen is a phone's. */
const PHONE = 600;

/**
 * Whether the card is on a phone, where the page is what a finger scrolls and a card takes only so much
 * of it. By the screen's shorter side, so a phone on its side is one still, and by the window's width, as
 * a narrow window beside another app is used like one; never by the window's height, which a keyboard
 * takes from, nor by the card's own width, which a wall's narrow column has too.
 *
 * Asked at each use, since a window changes.
 *
 * @returns Whether it is
 */
export function isPhone(): boolean {
  if (typeof window === 'undefined') return false;
  const { width = Infinity, height = Infinity } = window.screen ?? {};
  // A page still hidden in an app's web view may say none.
  const sides = [window.innerWidth, width, height].filter((side) => side > 0);
  return Math.min(...sides) < PHONE;
}
