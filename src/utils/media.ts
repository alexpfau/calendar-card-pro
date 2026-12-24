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
