/**
 * How much larger than asked text is drawn: a phone's text size and a browser's text-only zoom enlarge
 * every font, sizes in pixels included, and leave every length as it is. So a width the stylesheet
 * works out from its text's own size has to be told.
 *
 * It is the page's, so it is measured once for every card on it, on a box of its own that is taken out
 * again, and anew after what may come with another text size: a card of another size, or a page that
 * comes back on screen, as from the device's settings.
 */

import { computedPx } from './content-box';
import { lengthIn } from './events-room';

/**
 * What the stylesheet multiplies the list's date column by, and lengths in pixels that hold text: a
 * small month's gutter, a low grid's dates. Unwritten, 1.
 */
const TEXT_ZOOM = '--calendar-card-text-zoom';

/**
 * An em as large as the text is drawn, for a box that holds one line of it: today's tile, a cut line.
 * Unwritten, 1em, as it is wherever the browser enlarges an em with its text.
 */
const TEXT_EM = '--calendar-card-text-em';

/** That column's width, as the card writes it. */
const DATE_COLUMN = '--calendar-card-date-column-width';

const LINE_PX = 20;

/**
 * One line of text, 1em wide, out of reach of every theme and stylesheet but for the font's name and the
 * one property that says whether a phone may enlarge text, which the card inherits as well.
 */
const BOX = [
  'all: initial',
  'position: fixed',
  'visibility: hidden',
  'contain: layout style',
  'display: block',
  'width: 1em',
  `font: ${LINE_PX}px/1 sans-serif`,
  // Its line is as tall in any font, and this one the page has already loaded.
  'font-family: inherit',
  '-webkit-text-size-adjust: inherit',
  'text-size-adjust: inherit',
]
  .map((declaration) => `${declaration} !important`)
  .join(';');

/** The line as it was drawn, and the frame it was measured in. */
let line: { readonly height: number; readonly em: number; readonly frame: unknown } | undefined;

const frameNow = (): unknown => document.timeline?.currentTime ?? undefined;

function measure(): typeof line {
  const box = document.createElement('div');
  box.style.cssText = BOX;
  box.textContent = '0';
  document.body.append(box);
  const { height, width } = getComputedStyle(box);
  const drawn = { height: computedPx(height), em: computedPx(width), frame: frameNow() };
  box.remove();
  // Nothing is laid out in a page that isn't shown, which is asked again.
  return drawn.height > 0 && drawn.em > 0 ? drawn : undefined;
}

/** Has the next card ask anew. Once a frame, however many cards changed in it. */
export function forgetTextZoom(): void {
  const now = frameNow();
  if (now === undefined || line?.frame !== now) line = undefined;
}

/** Written only where it says something, so nothing is at the usual size. */
function write(card: HTMLElement, property: string, value: string): void {
  if (card.style.getPropertyValue(property) === value) return;
  if (value) card.style.setProperty(property, value);
  else card.style.removeProperty(property);
}

/** A line's height may be rounded to a whole pixel. */
const enlarged = (zoom: number): string => (zoom > 1.05 ? zoom.toFixed(3) : '');

/**
 * Writes both on a card where text is drawn larger. Nothing is written at the usual size.
 *
 * @param card - The card's `ha-card`
 */
export function syncTextZoom(card: HTMLElement | null): void {
  if (!card) return;
  line ??= measure();
  if (!line) return;
  const em = enlarged(line.height / line.em);
  write(card, TEXT_EM, em && `${em}em`);
  const column = card.style.getPropertyValue(DATE_COLUMN);
  // An em is enlarged with its text in one browser and not in another. What a variable or a sum holds
  // can't be told from how it is written, and stays as it is.
  const relative = /\dr?(?:em|ex|ch|lh)\b/i.test(column);
  const zoom = column.includes('(') ? '' : relative ? em : enlarged(line.height / LINE_PX);
  write(card, TEXT_ZOOM, zoom);
}

/**
 * A CSS length that holds text, in pixels and in step with how large the text is drawn.
 *
 * @param length - The length
 * @param area - An element in the card, which it is read in
 * @returns The pixels, or null for one that is none by itself, as a percentage
 */
export function textLengthIn(length: string, area: Element): number | null {
  const px = /^[\d.]+px$/.test(length) ? computedPx(length) : lengthIn(length, area, null);
  return px && px * (computedPx(getComputedStyle(area).getPropertyValue(TEXT_ZOOM)) || 1);
}
