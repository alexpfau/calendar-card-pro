/**
 * Days drawn on either side of those in view, where a card scrolls on through them without an end:
 * Tab goes through what is in view and then on past the days, and a screen reader reads that alone.
 */

/** What of a day Tab can go to. */
export const FOCUSABLE = '[tabindex]:not([tabindex^="-"]), button, a[href], input';

/**
 * Keeps Tab from what is out of view, and what is out of view from a screen reader.
 *
 * @param box - A day, or a part of one
 * @param isIn - Whether it is in view
 * @param isRead - Whether it is read all the same, as one whose edge shows and can be pressed
 */
export function veil(box: Element, isIn: boolean, isRead = isIn): void {
  if (isRead) box.removeAttribute('aria-hidden');
  else box.setAttribute('aria-hidden', 'true');
  if (isIn) {
    for (const each of box.querySelectorAll<HTMLElement>('[data-tab]')) {
      const { tab } = each.dataset;
      delete each.dataset.tab;
      if (tab) each.setAttribute('tabindex', tab);
      else each.removeAttribute('tabindex');
    }
    return;
  }
  for (const each of box.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    const tab = each.getAttribute('tabindex') ?? '';
    if (tab.startsWith('-')) continue;
    each.dataset.tab = tab;
    each.setAttribute('tabindex', '-1');
  }
}
