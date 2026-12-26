/**
 * How much larger than asked text is drawn: a phone's text size and a browser's text-only zoom enlarge
 * every font, sizes in pixels included, and leave every length as it is. So a width the stylesheet
 * works out from its text's own size has to be told.
 */

import { computedPx } from './content-box';

/** What the stylesheet multiplies the list's date column by; unwritten, 1. */
const TEXT_ZOOM = '--calendar-card-text-zoom';

/** That column's width, as the card writes it. */
const DATE_COLUMN = '--calendar-card-date-column-width';

/** The size of the line it is measured on, `ha-card::after` in `rendering/styles/list.ts`. */
const LINE_PX = 20;

/**
 * Measures it, and writes it on the card where text is drawn larger. Nothing is written at the usual
 * size, or where nothing is laid out.
 *
 * @param card - The card's `ha-card`
 */
export function syncTextZoom(card: HTMLElement | null): void {
  if (!card) return;
  const { height, width } = getComputedStyle(card, '::after');
  // The line is 1em wide, and an em is enlarged with its text in one browser and not in another.
  const em = computedPx(width);
  const relative = /\dr?(?:em|ex|ch|lh)\b/i.test(card.style.getPropertyValue(DATE_COLUMN));
  const zoom = em && computedPx(height) / (relative ? em : LINE_PX);
  // A line's height may be rounded to a whole pixel.
  const written = zoom > 1.05 ? zoom.toFixed(3) : '';
  if (card.style.getPropertyValue(TEXT_ZOOM) === written) return;
  if (written) card.style.setProperty(TEXT_ZOOM, written);
  else card.style.removeProperty(TEXT_ZOOM);
}
