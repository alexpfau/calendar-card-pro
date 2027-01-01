/**
 * A `ResizeObserver` that says nothing of what is in a card at rest, far out of the window and without its
 * boxes, and nothing of what has them back at the size it had. The card's own is in `utils/rests.ts`, which
 * this file cannot import at run time.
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
      const isAsBefore =
        gone.delete(target) && heardAt.get(target) === size && !target.closest('[data-rests-anew]');
      heardAt.set(target, size);
      return !isAsBefore;
    });
    if (!sizes?.length || news.length > 0) heard(news, observer);
  });
};
