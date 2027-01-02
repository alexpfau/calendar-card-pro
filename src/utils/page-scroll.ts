/**
 * What a card, or something in it, is scrolled up and down by: the page, or a column of its own a
 * dashboard, or the card's events area, scrolls.
 */

/**
 * The element whose shadow root an element is in.
 *
 * @param element - The element
 * @returns The host, or null in the document itself
 */
export function hostOf(element: Element): Element | null {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** Boxes that can't be scrolled for a moment only, as what moved them by itself is ended (`Landing`). */
export const heldBoxes = new WeakSet<Element>();

/**
 * The nearest box around an element that scrolls up and down.
 *
 * @param element - The element
 * @returns The box, or null where the page scrolls it
 */
export function verticalScrollerOf(element: Element): Element | null {
  let node: Element | null = element;
  while ((node = node.parentElement ?? hostOf(node))) {
    if (node === document.body || node === document.documentElement) return null;
    if (
      node.scrollHeight > node.clientHeight &&
      (heldBoxes.has(node) || /auto|scroll/.test(getComputedStyle(node).overflowY))
    ) {
      return node;
    }
  }
  return null;
}

/**
 * Scrolls what an element scrolls with, at once.
 *
 * @param element - The element
 * @param by - How far down, in pixels
 */
export function scrollBehind(element: Element, by: number): void {
  const column = verticalScrollerOf(element);
  if (column) column.scrollTop += by;
  else window.scrollBy({ top: by, behavior: 'instant' });
}
