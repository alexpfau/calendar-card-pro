/**
 * The one wide line: at which width a layout draws its wide form, and how it holds it.
 *
 * Every layout with a wide and a narrow form asks here, so they all change form at one width, by
 * one rule. The width is the calendar's, a docked sidebar already taken off it. A layout whose
 * wide form needs more than width, room below it say, asks that beside this. Neither week numbers
 * nor the text's size move the line. A layout keeps its form in a {@link WideForm}, whose memory
 * decides which of the line's two widths applies.
 */

import { isShown } from './helpers';
import { UI } from '../config/constants';

/** The two widths a wide form keeps, in CSS pixels. */
export interface WideLine {
  /** The narrowest calendar that draws the wide form, first drawn or held through a resize. */
  readonly holdPx: number;
  /** The narrowest calendar a card that has shown its narrow form turns wide again at. */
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
 * @param wasNarrow - Whether its narrow form has been seen since it was last wide; not on a first
 *   draw, which starts wide wherever a wide form would be held
 * @param line - The layout's line
 * @returns True for the wide form
 */
export function isWideAt(widthPx: number, wasNarrow: boolean, line: WideLine = WIDE_LINE): boolean {
  return widthPx >= (wasNarrow ? line.enterPx : line.holdPx);
}

/**
 * One layout's form, and what it remembers of it.
 *
 * The form follows every width, whether or not the layout is on screen. That it was narrow is
 * remembered only once the narrow form was seen (`seen`): a card measured while it draws another
 * layout, or laid out before it shows, has no form yet to hold, and starts where a fresh one does.
 */
export class WideForm {
  private _narrow = false;
  private _seenNarrow = false;

  /** Whether the layout draws its narrow form; the wide one until it is fitted. */
  get narrow(): boolean {
    return this._narrow;
  }

  /**
   * Decides the form at a width.
   *
   * @param widthPx - The calendar's width, in CSS pixels
   * @param line - The layout's line
   * @param allowed - Whether what the wide form needs beside width is there, room below it say. A
   *   form it took away comes back as one the width did, once both are there again.
   * @returns Whether the form changed
   */
  fit(widthPx: number, line: WideLine = WIDE_LINE, allowed = true): boolean {
    const narrow = !allowed || !isWideAt(widthPx, this._seenNarrow, line);
    if (!narrow) this._seenNarrow = false;
    if (narrow === this._narrow) return false;
    this._narrow = narrow;
    return true;
  }

  /**
   * Whether the wide form would be drawn at another width, from where the layout is now.
   *
   * @param widthPx - That width, in CSS pixels
   * @param line - The layout's line
   */
  wouldBeWide(widthPx: number, line: WideLine = WIDE_LINE): boolean {
    return isWideAt(widthPx, this._seenNarrow, line);
  }

  /** Lets go of having been seen narrow, where that was for the room something beside it took. */
  forget(): void {
    this._seenNarrow = false;
  }

  /**
   * Notes what the layout has just drawn, after every render of it.
   *
   * @param drawn - Its narrow form as drawn, or null where it drew none, as while events load
   */
  seen(drawn: Element | null): void {
    if (this._narrow && !this._seenNarrow && drawn) this._seenNarrow = isShown(drawn);
  }
}
