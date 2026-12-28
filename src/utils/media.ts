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
 * Asked at each use, since a window changes; {@link onPhoneChange} tells when.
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

/** Who hears that the window became a phone's or stopped being one, and what it was when last looked at. */
const hearers = new Set<() => void>();
let wasPhone = false;
let lastLook = 0;

/** How long after a window's last change its screen is looked at again, in milliseconds. */
const SCREEN_FOLLOWS = 250;

const look = (): void => {
  const phone = isPhone();
  if (phone === wasPhone) return;
  wasPhone = phone;
  for (const changed of [...hearers]) changed();
};

/** Looks now, and once more after the last change: WebKit says a screen's new size only after the window's. */
const resized = (): void => {
  look();
  clearTimeout(lastLook);
  lastLook = window.setTimeout(look, SCREEN_FOLLOWS);
};

/**
 * Tells as the answer of {@link isPhone} changes, which nothing else need say: a card in a column keeps
 * its width while the window around it crosses a phone's. All who ask share one listener, which is there
 * while anybody does.
 *
 * @param changed - Hears of it, told once however often it asks
 * @returns Stops it, to be called as the card leaves the page or no longer goes by a phone
 */
export function onPhoneChange(changed: () => void): () => void {
  if (hearers.size === 0) {
    wasPhone = isPhone();
    window.addEventListener('resize', resized);
  }
  hearers.add(changed);
  return () => {
    if (hearers.delete(changed) && hearers.size === 0) {
      window.removeEventListener('resize', resized);
      clearTimeout(lastLook);
    }
  };
}
