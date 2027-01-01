/**
 * What is far out of view and has given up its boxes, which Safari would go through for each step of a
 * scroll: a far day of the Day List (`month-days.ts`) and the body of a far card (`far-cards.ts`).
 */

/** Set on it, for the stylesheet. */
export const RESTS = 'data-rests';

/** Set on a card that has its boxes back with its text in another font, which is news at any size. */
export const ANEW = 'data-rests-anew';

/** Said by a far card, in its frame, as its body has its boxes back: to what waits to measure it. */
export const BOXED = 'calendar-card-boxed';

/**
 * Whether something has a box as far as that goes: what rests is measured once it has them again. A card's
 * heading and toolbar keep theirs.
 */
export const hasBoxes = (item: Element): boolean =>
  !item.closest(`[${RESTS}], .header-container`)?.hasAttribute(RESTS);

/** Whether its text is in another font since it rested, which changes what fits at the size it had. */
export const isAnew = (item: Element): boolean => item.closest(`[${ANEW}]`) !== null;

/**
 * Has something that measures the body of a card at rest wait until that has its boxes again.
 *
 * @param root - What the card is drawn in
 * @param measure - Runs then, once however often the same function waits
 * @returns Drops it, or null where the body has its boxes and it may measure now
 */
export const onceBoxed = (
  root: ParentNode | null | undefined,
  measure: () => void,
): (() => void) | null => {
  const frame = root?.querySelector(`ha-card[${RESTS}]`);
  if (!frame) return null;
  frame.addEventListener(BOXED, measure, { once: true });
  return () => frame.removeEventListener(BOXED, measure);
};

/**
 * Measures a card in the next frame, and where it has come to rest by then, in the first frame its body has
 * its boxes again: without them every text has no size, and nothing else would ask for it once more. What
 * measures a card later than in its draw does it through here, as `watchSizes` is for what it hears.
 *
 * @param root - What the card is drawn in
 * @param measure - Measures it
 * @returns Drops it
 */
export const measureSoon = (
  root: ParentNode | null | undefined,
  measure: () => void,
): (() => void) => {
  let drop: () => void;
  const ask = (): void => {
    const frame = requestAnimationFrame(() => {
      const waiting = onceBoxed(root, ask);
      if (waiting) drop = waiting;
      else measure();
    });
    drop = () => cancelAnimationFrame(frame);
  };
  ask();
  return () => drop();
};

/**
 * A `ResizeObserver` that says nothing of what gives up its boxes, as that is no size to draw by, and nothing
 * of what has them back at the size it had, its text in the font it had: measuring all of a card again is half of what waking it costs.
 * Every one in the card is made here.
 *
 * @param heard - Hears the sizes, as a `ResizeObserver`'s callback does
 * @returns The observer
 */
export const watchSizes = (heard: ResizeObserverCallback): ResizeObserver => {
  const heardAt = new WeakMap<Element, string>();
  const gone = new WeakSet<Element>();
  return new ResizeObserver((sizes, observer) => {
    // Optional for the stand-ins of the tests, which name no element.
    const news = sizes?.filter(({ target, contentRect, borderBoxSize }) => {
      if (!target) return true;
      if (!hasBoxes(target)) {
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
