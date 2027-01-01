/**
 * A `ResizeObserver` that says nothing of what is in a card at rest, far out of the window and without
 * its boxes. The card's own is in `utils/rests.ts`, which this file cannot import at run time.
 *
 * @param heard - Hears the sizes, as a `ResizeObserver`'s callback does
 * @returns The observer
 */
export const watchSizes = (heard: ResizeObserverCallback): ResizeObserver =>
  new ResizeObserver((sizes, observer) => {
    // Optional for the stand-ins of the tests, which name no element. No heading is in this file.
    const gone = sizes?.filter(({ target }) => target?.closest('[data-rests]')) ?? [];
    if (gone.length === 0) heard(sizes, observer);
    else if (gone.length < sizes.length) {
      heard(
        sizes.filter((size) => !gone.includes(size)),
        observer,
      );
    }
  });
