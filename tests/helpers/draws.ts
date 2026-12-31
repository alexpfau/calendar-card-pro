/** How often a card draws, and what its heading's dates tell a screen reader as they change. */
import { onTestFinished } from 'vitest';

interface Drawn extends HTMLElement {
  updated?(changed: Map<PropertyKey, unknown>): void;
}

const REGION = '.toolbar-range-text';

/**
 * Watches a card from here on, until the test ends.
 *
 * Each date its heading comes to say is told with what the region was at two moments: as the words
 * changed in it, and once the task that changed them was over, no sooner than which a browser asks. A
 * reader hears them only where it is `polite` at both, and is kept from them only where it is `off` at
 * both. Anything else is `torn`: a region that changes meanwhile, or one that says neither.
 *
 * @param element - The card
 * @returns How often it drew since, and those dates, as `Mar 23 – 29: said`, `… unsaid` or `… torn`
 */
export function watchDraws(element: HTMLElement) {
  const card = element as Drawn;
  const region = () => card.shadowRoot!.querySelector(REGION)!;
  const mode = () => region().getAttribute('aria-live');
  const words = () => region().textContent!.replace(/\s+/g, ' ').trim();
  const heard: string[] = [];
  let count = 0;
  let last = words();
  const changed = () => {
    const says = words();
    if (says === last) return;
    last = says;
    const at = heard.push(`${says}: torn`) - 1;
    const then = mode();
    setImmediate(() => {
      if (then !== mode()) return;
      if (then === 'polite') heard[at] = `${says}: said`;
      if (then === 'off') heard[at] = `${says}: unsaid`;
    });
  };

  // Lit writes the words into the text node it has; one in its place is seen as the card has drawn.
  const data = Object.getOwnPropertyDescriptor(CharacterData.prototype, 'data')!;
  Object.defineProperty(CharacterData.prototype, 'data', {
    ...data,
    set(this: CharacterData, value: string) {
      data.set!.call(this, value);
      if (this.isConnected && region()?.contains(this)) changed();
    },
  });
  onTestFinished(() => void Object.defineProperty(CharacterData.prototype, 'data', data));

  const updated = card.updated!;
  card.updated = function (this: Drawn, properties) {
    updated.call(this, properties);
    count += 1;
    changed();
  };
  return {
    draws: () => count,
    heard: () => heard,
    /** What the region is now. */
    mode,
  };
}
