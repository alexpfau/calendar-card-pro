/**
 * What is far out of view and has given up its boxes, which Safari would go through for each step of a
 * scroll: a far day of the Day List (`month-days.ts`) and the body of a far card (`far-cards.ts`).
 */

/** Set on it, for the stylesheet. */
export const RESTS = 'data-rests';

/**
 * Whether something has a box as far as that goes: what rests is measured once it has them again. A card's
 * heading and toolbar keep theirs.
 */
export const hasBoxes = (item: Element): boolean =>
  !item.closest(`[${RESTS}], .header-container`)?.hasAttribute(RESTS);

/**
 * A `ResizeObserver` that says nothing of what gives up its boxes: that is no size to draw by, and the
 * one it has with its boxes is told once it has them back. Every one in the card is made here.
 *
 * @param heard - Hears the sizes, as a `ResizeObserver`'s callback does
 * @returns The observer
 */
export const watchSizes = (heard: ResizeObserverCallback): ResizeObserver =>
  new ResizeObserver((sizes, observer) => {
    // Optional for the stand-ins of the tests, which name no element.
    const gone = sizes?.filter(({ target }) => target && !hasBoxes(target)) ?? [];
    if (gone.length === 0) heard(sizes, observer);
    else if (gone.length < sizes.length) {
      heard(
        sizes.filter((size) => !gone.includes(size)),
        observer,
      );
    }
  });
