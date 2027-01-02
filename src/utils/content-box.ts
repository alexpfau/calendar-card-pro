/**
 * Where a box's text lays out along the inline axis.
 *
 * The boxes that cut their text at their inline edges keep room there for marks and glyphs that
 * lean past them: padding, given back by a negative margin of the same size ("Marks above and
 * below the line" in styles.ts). Their border box, and so `getBoundingClientRect()` and
 * `clientWidth`, is that much wider on each side than the space their text has. Script that
 * compares one of them with text, a label or the room left on a line reads these instead.
 */

/** A px value of a computed style, the first of several, or 0. */
export function computedPx(value: string): number {
  return Number.parseFloat(value) || 0;
}

function styleOf(element: Element): CSSStyleDeclaration {
  return (element.ownerDocument.defaultView ?? window).getComputedStyle(element);
}

/**
 * A laid-out box's border-box width in its own CSS pixels, which no transform changes.
 *
 * @param style - Its computed style
 * @param inline - Its inline padding and border, both sides together
 * @returns The width; 0 where it reports none in pixels
 */
function ownBorderBox(style: CSSStyleDeclaration, inline: number): number {
  const width = Number.parseFloat(style.width);
  if (!Number.isFinite(width)) return 0;
  return style.boxSizing === 'border-box' ? width : width + inline;
}

/**
 * How many of the page's pixels one of a box's own takes along the inline axis: less than 1 while
 * an ancestor scales it down, as a panel growing in from a press does, and 1 where nothing scales
 * it or it is not laid out.
 *
 * @param element - The box
 * @param rect - Its border box, where the caller has read it already
 * @returns The scale
 */
export function pageScale(
  element: Element,
  rect: DOMRect = element.getBoundingClientRect(),
): number {
  const style = styleOf(element);
  const inline =
    computedPx(style.borderLeftWidth) +
    computedPx(style.paddingLeft) +
    computedPx(style.borderRightWidth) +
    computedPx(style.paddingRight);
  const borderBox = ownBorderBox(style, inline);
  return borderBox > 0 && rect.width > 0 ? rect.width / borderBox : 1;
}

/**
 * A box's size in its own CSS pixels, fractions included, which no transform changes. `offsetHeight`
 * and `offsetWidth` round them away, so what begins at such a box's edge, as the fade under a pinned
 * row, would stand off it or reach under it by up to half a pixel.
 *
 * @param element - The box, or nothing
 * @returns Its border box's width and height; 0 for no box
 */
export function ownSize(element: Element | null | undefined): { width: number; height: number } {
  if (!element) return { width: 0, height: 0 };
  const rect = element.getBoundingClientRect();
  const scale = pageScale(element, rect);
  return { width: rect.width / scale, height: rect.height / scale };
}

/**
 * A box's border box with its inline sides brought in to its content box.
 *
 * In the page's pixels, as the rectangle is: lengths come in the card's own and are scaled to
 * it, so a card an ancestor scales or zooms is read like any other. A box with no inline padding
 * or border comes back as it was read.
 *
 * @param element - The box
 * @param rect - Its border box, where the caller has read it already
 * @returns The box from its content's inline start to its content's inline end
 */
export function inlineContentBox(
  element: Element,
  rect: DOMRect = element.getBoundingClientRect(),
): DOMRect {
  const style = styleOf(element);
  const left = computedPx(style.borderLeftWidth) + computedPx(style.paddingLeft);
  const right = computedPx(style.borderRightWidth) + computedPx(style.paddingRight);
  if (left === 0 && right === 0) return rect;
  // An unlaid-out box reports no width in pixels, and is read at the scale of 1.
  const borderBox = ownBorderBox(style, left + right);
  const scale = borderBox > 0 && rect.width > 0 ? rect.width / borderBox : 1;
  return new DOMRect(
    rect.left + left * scale,
    rect.top,
    Math.max(0, rect.width - (left + right) * scale),
    rect.height,
  );
}

/**
 * The width a box's text has, as `clientWidth` reads it: whole pixels, less the inline padding.
 *
 * Whole pixels on purpose. The fits that read a width were tuned against `clientWidth`, and a
 * width read to the fraction moves their decisions where one falls within half a pixel of its
 * threshold: a title the card cut beside its time went below it. The room is a whole number of
 * pixels, so this is exactly the reading the box had without it.
 *
 * @param element - The box
 * @returns Its content-box width, as `clientWidth` reads it
 */
export function inlineContentWidth(element: HTMLElement): number {
  const style = styleOf(element);
  return element.clientWidth - computedPx(style.paddingLeft) - computedPx(style.paddingRight);
}

/** What a month's page turns in, which has no box of its own at rest (`rendering/page-turn.ts`). */
const BOXLESS = '.month-pane, .month-sheet';

/**
 * What an element lays out directly: its children, those without a box of their own by what is in them.
 *
 * @param element - The element
 * @returns Each of them, in order
 */
export const boxesIn = (element: Element): HTMLElement[] =>
  [...(element.children as HTMLCollectionOf<HTMLElement>)].flatMap((child) =>
    child.matches(BOXLESS) ? boxesIn(child) : [child],
  );
