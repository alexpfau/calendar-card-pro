/**
 * Where today's overdue entry goes by a day header's date line: Grid's rule, which Columns follows
 * (backlog item 632). The entry comes right after the line's last part, the number, the month, or
 * the weather where there is one, a gap clear of it, and the date's own weather gives way for it.
 * Only where the line leaves no room for it does the entry take a second line under the date.
 * Both layouts read the line off the page and ask {@link onDateLine}; neither has a rule of its own.
 */

/** The gap between the date's line and the overdue entry after it, and after the entry. */
export const MARK_GAP = 4;

/** What draws on a date's line before its weather, which gives way to an entry: number, month. */
export const DATE_LINE_FIXED = '.column-date-content > .day, .column-date-content > .month';

/** What draws on a day header's date line: its number, its month and its weather. */
export const DATE_LINE =
  '.column-date-content > .day, .column-date-content > .month, .column-date-content > .weather';

/**
 * Where a part of the date's line draws its text: its box inside its inline padding, which the
 * weather takes as room for its ink and hands back with a negative margin, so its box reaches past
 * its track by as much.
 *
 * @param part - The part
 * @param laid - Takes a box read off the page to layout pixels ({@link layoutScale})
 * @returns Its ink's box, in layout pixels
 */
export const inkBox = (part: Element, laid: (box: DOMRect) => DOMRect): DOMRect => {
  const box = laid(part.getBoundingClientRect());
  const style = getComputedStyle(part);
  const left = parseFloat(style.paddingLeft) || 0;
  const right = parseFloat(style.paddingRight) || 0;
  return new DOMRect(box.left + left, box.top, Math.max(0, box.width - left - right), box.height);
};

/**
 * How much a transform on an ancestor scales an element as drawn: its box read off the page over its
 * laid-out width. The full-size overlay grows its frame from a tenth of its size (`overlay.ts` ›
 * `_position`), and no resize reports it, so a measurement taken during the grow, then written back
 * as a margin or a padding, which are layout pixels, would stay that much too small until something
 * else resized (backlog item 591). Every box a measurement reads is divided by it. 1 where nothing is
 * laid out to compare with.
 *
 * @param element - The element, wide enough that its rounded `offsetWidth` errs by a hair
 * @returns The scale
 */
export const layoutScale = (element: HTMLElement): number => {
  const laid = element.offsetWidth;
  const drawn = element.getBoundingClientRect().width;
  return laid > 0 && drawn > 0 ? drawn / laid : 1;
};

/** Where an entry goes by a header's date line. */
export interface DateLinePlace {
  /** On the line, after its last part, or on a second line under it. */
  readonly place: 'date' | 'below';
  /**
   * The offset from the header's inline start: after the line, else where the line starts, so a
   * second line stands under it.
   */
  readonly inline: number;
  /** On the line, how far the line's lowest part stands above the header's bottom; else 0. */
  readonly block: number;
  /**
   * On the line, how far the line's lowest part stands above the date's own bottom, which no
   * padding of the header moves; else 0.
   */
  readonly rise: number;
  /** The parts of the line, which a font or a theme can widen with nothing redrawn. */
  readonly parts: readonly Element[];
}

/**
 * Where an entry goes by a header's date line, read off the page: after the line where its header
 * leaves it a gap and its own width on either side, else on a second line.
 *
 * A part drawn empty has no box and takes no room. The weather is part of the line, since an entry
 * placed after the month alone was drawn over it.
 *
 * @param cell - The header's box, in layout pixels
 * @param date - The header's date, `.column-date-content`
 * @param width - The entry's width on one line
 * @param rtl - Whether the header runs right to left
 * @param laid - Takes a box read off the page to layout pixels ({@link layoutScale})
 * @param selector - What counts as the line, {@link DATE_LINE} unless told
 * @returns Where the entry goes
 */
export function onDateLine(
  cell: DOMRect,
  date: HTMLElement,
  width: number,
  rtl: boolean,
  laid: (box: DOMRect) => DOMRect,
  selector: string = DATE_LINE,
): DateLinePlace {
  const parts = [...date.querySelectorAll(selector)];
  const boxes = parts
    .map((part) => inkBox(part, laid))
    .filter((box) => box.width > 0 && box.height > 0);
  const line = boxes.length ? boxes : [laid(date.getBoundingClientRect())];
  const edge = rtl
    ? cell.right - Math.min(...line.map((box) => box.left))
    : Math.max(...line.map((box) => box.right)) - cell.left;
  const lead = rtl
    ? cell.right - Math.max(...line.map((box) => box.right))
    : Math.min(...line.map((box) => box.left)) - cell.left;
  if (cell.width - edge >= width + 2 * MARK_GAP) {
    const bottom = Math.max(...line.map((box) => box.bottom));
    return {
      place: 'date',
      inline: Math.round(edge + MARK_GAP),
      block: Math.max(0, Math.round(cell.bottom - bottom)),
      rise: Math.max(0, Math.round(laid(date.getBoundingClientRect()).bottom - bottom)),
      parts,
    };
  }
  return { place: 'below', inline: Math.max(0, Math.round(lead)), block: 0, rise: 0, parts };
}
