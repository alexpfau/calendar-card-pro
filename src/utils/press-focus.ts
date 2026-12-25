/**
 * What a press leaves behind where it changes what is under the finger: the rest of the press, which
 * must not act on what came up, and focus, which goes to what is there now.
 */

import { TIMING } from '../config/constants';

/** How long after a press that brought something up another is still the same one: a double tap's. */
const DOUBLE_TAP = 300;

/** What a press may still send at what it brought up (`guardPress`). */
const GUARDED = ['pointerdown', 'mousedown', 'click'];

/**
 * Keeps what a press still sends off what it brought under the finger: the mouse press and the click a
 * browser derives from a finger, aimed where it lifted, and the second press of a double tap, with
 * every press that follows as soon. A later one is a new press, and ends it. A click of no count is assistive technology's, which owes nothing.
 *
 * @param root - The card's shadow root, which hears both before anything in it
 * @param within - How soon a press follows as another of the same, in milliseconds
 * @returns Ends it
 */
export function guardPress(
  root: HTMLElement | DocumentFragment | undefined,
  within = DOUBLE_TAP,
): (() => void) | undefined {
  if (!root) return undefined;
  let pressed = performance.now();
  const refuse = (ev: Event): void => {
    if (ev.type === 'click' && (ev as MouseEvent).detail === 0) return;
    if (ev.type === 'pointerdown') {
      const now = performance.now();
      if (now - pressed > within) {
        end();
        return;
      }
      pressed = now;
      clearTimeout(timer);
      timer = setTimeout(end, TIMING.DERIVED_CLICK_WINDOW);
    }
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  const end = (): void => {
    clearTimeout(timer);
    for (const type of GUARDED) root.removeEventListener(type, refuse, true);
  };
  let timer = setTimeout(end, TIMING.DERIVED_CLICK_WINDOW);
  for (const type of GUARDED) root.addEventListener(type, refuse, true);
  return end;
}

/** What days hold that a press acts on. */
const PRESSED =
  'a[href], button:not(.calendars-hidden-show), [role="button"], [role="gridcell"], [role="checkbox"]';

/**
 * Keeps presses off days that are only drawn until another page's events are in, which the toolbar
 * names already: a click, a finger's or assistive technology's, and the two keys that press a button.
 * Swipes, scrolling and every other key stay, and so does what the card's own tap does beside them.
 *
 * @param root - The card's shadow root, which hears each before anything in it
 * @returns Ends it
 */
export function refuseStalePresses(root: HTMLElement | DocumentFragment): () => void {
  const refuse = (ev: Event): void => {
    const { key } = ev as KeyboardEvent;
    if (ev.type === 'keydown' && key !== 'Enter' && key !== ' ') return;
    const target = ev.target as Element;
    if (!target.closest('.content-container') || !target.closest(PRESSED)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  for (const type of ['click', 'keydown']) root.addEventListener(type, refuse, true);
  return () => {
    for (const type of ['click', 'keydown']) root.removeEventListener(type, refuse, true);
  };
}

/**
 * Moves focus, with its ring only where a key asked for it. A browser that does not take the option
 * decides by the press itself, as it does everywhere else. What takes no focus of its own, as a date
 * nothing happens on, takes it this once, and is no stop of the Tab key's.
 *
 * @param element - Where focus goes
 * @param ring - Whether it shows; by the browser's own rule where not said
 */
export function focusOn(element: HTMLElement | null, ring?: boolean): void {
  if (!element) return;
  if (element.tabIndex < 0 && !element.hasAttribute('tabindex')) {
    element.setAttribute('tabindex', '-1');
    element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true });
  }
  element.focus({
    preventScroll: true,
    ...(ring !== undefined && { focusVisible: ring }),
  } as FocusOptions);
}
