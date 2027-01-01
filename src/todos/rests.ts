/** Whether its text is in another font since it rested, which changes what fits at the size it had. */
export const isAnew = (item: Element): boolean => item.closest('[data-rests-anew]') !== null;

/**
 * Measures a card in the next frame, and where it has come to rest by then, in the first frame its body has
 * its boxes again. The card's own is in `utils/rests.ts`, which this file cannot import at run time.
 *
 * @param root - What the card is drawn in
 * @param measure - Measures it
 * @returns Drops it
 */
export const measureSoon = (root: ParentNode | null, measure: () => void): (() => void) => {
  let drop: () => void;
  const ask = (): void => {
    const frame = requestAnimationFrame(() => {
      const resting = root?.querySelector('ha-card[data-rests]');
      if (!resting) return measure();
      resting.addEventListener('calendar-card-boxed', ask, { once: true });
      drop = () => resting.removeEventListener('calendar-card-boxed', ask);
    });
    drop = () => cancelAnimationFrame(frame);
  };
  ask();
  return () => drop();
};

/**
 * A `ResizeObserver` that says nothing of what is in a card at rest, far out of the window and without its
 * boxes, and nothing of what has them back at the size it had. The card's own is in `utils/rests.ts` as well.
 *
 * @param heard - Hears the sizes, as a `ResizeObserver`'s callback does
 * @returns The observer
 */
export const watchSizes = (heard: ResizeObserverCallback): ResizeObserver => {
  const heardAt = new WeakMap<Element, string>();
  const gone = new WeakSet<Element>();
  return new ResizeObserver((sizes, observer) => {
    // Optional for the stand-ins of the tests, which name no element. No heading is in this file.
    const news = sizes?.filter(({ target, contentRect, borderBoxSize }) => {
      if (!target) return true;
      if (target.closest('[data-rests]')) {
        gone.add(target);
        return false;
      }
      const { inlineSize, blockSize } = borderBoxSize?.[0] ?? {};
      const size = [contentRect?.width, contentRect?.height, inlineSize, blockSize]
        .map((px) => px?.toFixed(2))
        .join();
      const isAsBefore = gone.delete(target) && heardAt.get(target) === size && !isAnew(target);
      heardAt.set(target, size);
      return !isAsBefore;
    });
    if (!sizes?.length || news.length > 0) heard(news, observer);
  });
};
