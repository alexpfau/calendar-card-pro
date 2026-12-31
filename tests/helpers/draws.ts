/** How often a card draws, and what its heading's dates tell a screen reader as they change. */

interface Drawn extends HTMLElement {
  updated?(changed: Map<PropertyKey, unknown>): void;
}

/**
 * Watches a card from here on.
 *
 * @param element - The card
 * @returns How often it drew since, and each date its heading came to say with what the region was once
 *   the task that drew it was over: a browser asks that no sooner than in its next frame
 */
export function watchDraws(element: HTMLElement) {
  const card = element as Drawn;
  const region = () => card.shadowRoot!.querySelector('.toolbar-range-text')!;
  const words = () => region().textContent!.replace(/\s+/g, ' ').trim();
  const heard: string[] = [];
  let count = 0;
  let last = words();
  const updated = card.updated!;
  card.updated = function (this: Drawn, changed) {
    updated.call(this, changed);
    count += 1;
    const says = words();
    if (says === last) return;
    last = says;
    setImmediate(() => heard.push(`${says}: ${region().getAttribute('aria-live')}`));
  };
  return {
    draws: () => count,
    heard: () => heard,
    /** What the region is now. */
    mode: () => region().getAttribute('aria-live'),
  };
}
