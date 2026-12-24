/**
 * The one wide line: at which width a layout draws its wide form, and how it holds it.
 *
 * Every layout with a wide and a narrow form asks here, so they all change form at one width, by
 * one rule. The width is the calendar's, a docked sidebar already taken off it. A layout whose
 * wide form needs more than width, room below it say, asks that beside this, and passes its own
 * form as `wasWide`. Neither week numbers nor the text's size move the line.
 */

import { UI } from '../config/constants';

/** The two widths a wide form keeps, in CSS pixels. */
export interface WideLine {
  /** The narrowest calendar a wide form is held at through a resize. */
  readonly holdPx: number;
  /** The narrowest calendar a narrow form turns wide at. */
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
 * The narrowest calendar that starts wide when it is drawn fresh (`UI.WIDE_LINE_FRESH`).
 *
 * @param line - The layout's line
 * @returns The width, in CSS pixels
 */
export function freshWidePx(line: WideLine = WIDE_LINE): number {
  return line[UI.WIDE_LINE_FRESH];
}

/**
 * Whether a layout draws its wide form at a width.
 *
 * @param widthPx - The calendar's width, in CSS pixels
 * @param wasWide - Whether it draws wide now, or null for a card drawn fresh, which holds no form
 * @param line - The layout's line
 * @returns True for the wide form
 */
export function isWideAt(
  widthPx: number,
  wasWide: boolean | null,
  line: WideLine = WIDE_LINE,
): boolean {
  if (wasWide === null) return widthPx >= freshWidePx(line);
  return widthPx >= (wasWide ? line.holdPx : line.enterPx);
}
