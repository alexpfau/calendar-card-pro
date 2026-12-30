/**
 * Days drawn on either side of those in view, where a card scrolls on through them without an end:
 * Tab goes through what is in view and then on past the days, and a screen reader reads that alone.
 */

/** What of a day Tab can go to. */
export const FOCUSABLE = '[tabindex]:not([tabindex^="-"]), button, a[href], input';

/**
 * What matches of what is in view, the veiled left out.
 *
 * @param root - Where to look
 * @param selector - What for
 * @returns It, in its order in the page
 */
export const seenIn = (root: ParentNode, selector: string): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(selector)].filter(
    (each) => !each.closest('[aria-hidden]'),
  );

/** What matches in a box, itself included. */
const within = (box: Element, selector: string): HTMLElement[] =>
  [box, ...box.querySelectorAll<HTMLElement>(selector)].filter((each): each is HTMLElement =>
    each.matches(selector),
  );

/**
 * Keeps Tab from what is out of view, and what is out of view from a screen reader.
 *
 * @param box - A day, or a part of one, which may take focus itself
 * @param isIn - Whether it is in view
 * @param isRead - Whether it is read all the same, as one whose edge shows and can be pressed
 */
export function veil(box: Element, isIn: boolean, isRead = isIn): void {
  if (isRead) box.removeAttribute('aria-hidden');
  else box.setAttribute('aria-hidden', 'true');
  if (isIn) {
    for (const each of within(box, '[data-tab]')) {
      const { tab } = each.dataset;
      delete each.dataset.tab;
      if (tab) each.setAttribute('tabindex', tab);
      else each.removeAttribute('tabindex');
    }
    return;
  }
  for (const each of within(box, FOCUSABLE)) {
    const tab = each.getAttribute('tabindex') ?? '';
    if (tab.startsWith('-')) continue;
    each.dataset.tab = tab;
    each.setAttribute('tabindex', '-1');
  }
}
