/**
 * The one wide line: at which width a layout draws its wide form, and how it holds it.
 *
 * Every layout with a wide and a narrow form asks here, so they all change form at one width, by
 * one rule. The width is the calendar's, a docked sidebar already taken off it. A layout whose
 * wide form needs more than width, room below it say, asks that beside this, and passes its own
 * form as `wasNarrow`. Neither week numbers nor the text's size move the line.
 */

import { UI } from '../config/constants';

/** The two widths a wide form keeps, in CSS pixels. */
export interface WideLine {
  /** The narrowest calendar that draws the wide form, first drawn or held through a resize. */
  readonly holdPx: number;
  /** The narrowest calendar a card made narrow turns wide again at. */
  readonly enterPx: number;
}

/**
 * A line held down to a width, with the band every wide form keeps above it.
 *
 * @param holdPx - The narrowest calendar the wide form is held at
 * @returns The line
 */
export function wideLineFrom(holdPx: number): WideLine {
  return { holdPx, enterPx: holdPx + UI.WIDE_LINE_BAND };
}

/** The line of every layout whose author set none of its own. */
export const WIDE_LINE: WideLine = wideLineFrom(UI.WIDE_LINE_HOLD);

/**
 * Whether a layout draws its wide form at a width.
 *
 * @param widthPx - The calendar's width, in CSS pixels
 * @param wasNarrow - Whether it draws its narrow form now; a card drawn fresh does not, so it
 *   starts wide wherever a wide one would be held
 * @param line - The layout's line
 * @returns True for the wide form
 */
export function isWideAt(widthPx: number, wasNarrow: boolean, line: WideLine = WIDE_LINE): boolean {
  return widthPx >= (wasNarrow ? line.enterPx : line.holdPx);
}
