/**
 * Grid and Columns pin today's overdue entry beside the number and above the month (item 709).
 * If the whole target cannot fit there, it stands under the date instead.
 */

const MARK_GAP = 4;
const EDGE_GAP = 3;
const MONTH_GAP = 2;
const WEATHER_GAP = 1;

/** The parts of the date whose sizes can affect the overdue target. */
export const DATE_PARTS =
  '.column-date-content > :is(.day, .month, .weekday, .weather, .today-indicator-container.inline)';

/**
 * Where a part of the date's line draws its text: its box inside its inline padding, which the
 * weather takes as room for its ink and hands back with a negative margin, so its box reaches past
 * its track by as much.
 *
 * @param part - The part
 * @param laid - Takes a box read off the page to layout pixels ({@link layoutScale})
 * @returns Its ink's box, in layout pixels
 */
const inkBox = (part: Element, laid: (box: DOMRect) => DOMRect): DOMRect => {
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
 * laid out to compare with, or the difference is within the resolution of `offsetWidth`.
 *
 * @param element - The element, wide enough that its rounded `offsetWidth` errs by a hair
 * @returns The scale
 */
export const layoutScale = (element: HTMLElement): number => {
  const laid = element.offsetWidth;
  const drawn = element.getBoundingClientRect().width;
  return laid > 0 && drawn > 0 && Math.abs(drawn - laid) > 1 ? drawn / laid : 1;
};

/** Where an entry goes by a header's date. */
interface DateLinePlace {
  /** Beside the number, or on a second line under the date. */
  readonly place: 'date' | 'below';
  /** The offset from the header's logical start. */
  readonly inline: number;
  /** How far the target's top stands below the header's top. */
  readonly block: number;
  /** How far the target's bottom stands above the date's bottom, independent of header padding. */
  readonly rise: number;
  /** The parts whose sizes can change without a redraw. */
  readonly parts: readonly Element[];
}

/**
 * Fits the overdue target in the slot beside the number, lifting it over weather only where their
 * tracks meet. The weekday spans two tracks; only its text takes up the slot.
 *
 * @param cell - The header's box, in layout pixels
 * @param date - The header's date, `.column-date-content`
 * @param width - The entry's width on one line
 * @param height - The entry's height
 * @param rtl - Whether the header runs right to left
 * @param laid - Takes a box read off the page to layout pixels ({@link layoutScale})
 * @returns Where the entry goes
 */
export function placeDateMark(
  cell: DOMRect,
  date: HTMLElement,
  width: number,
  height: number,
  rtl: boolean,
  laid: (box: DOMRect) => DOMRect,
): DateLinePlace {
  const parts = [...date.querySelectorAll(DATE_PARTS)];
  const day = parts.find((part) => part.classList.contains('day'));
  const dateBox = laid(date.getBoundingClientRect());
  const number = day ? laid(day.getBoundingClientRect()) : dateBox;
  const lead = rtl ? cell.right - number.right : number.left - cell.left;
  const below: DateLinePlace = {
    place: 'below',
    inline: Math.max(0, Math.round(lead)),
    block: 0,
    rise: 0,
    parts,
  };
  if (!day || number.width <= 0 || height <= 0) return below;
  const edge = rtl ? cell.right - number.left : number.right - cell.left;
  const inline = Math.ceil(edge + MARK_GAP);
  if (inline + width + EDGE_GAP > cell.width) return below;

  const month = parts.find((part) => part.classList.contains('month'));
  const weather = parts.find((part) => part.classList.contains('weather'));
  const left = rtl ? cell.right - inline - width : cell.left + inline;
  const acrossSlot = (box: DOMRect) =>
    box.width > 0 && box.height > 0 && box.left < left + width && box.right > left;
  let bottom = Math.min(
    dateBox.bottom,
    (month ? laid(month.getBoundingClientRect()).top : number.top + number.height / 2) - MONTH_GAP,
  );
  if (weather) {
    const box = inkBox(weather, laid);
    if (acrossSlot(box)) bottom = Math.min(bottom, box.top - (month ? WEATHER_GAP : MONTH_GAP));
  }
  // Account for rounding either consumer's offset to a layout pixel.
  const targetTop = bottom - height;
  const top = targetTop - 1;
  if (top < dateBox.top) return below;
  for (const part of parts) {
    if (part === day || part === month || part === weather) continue;
    let box: DOMRect;
    if (part.classList.contains('weekday')) {
      const range = part.ownerDocument.createRange();
      range.selectNodeContents(part);
      box = laid(range.getBoundingClientRect?.() ?? part.getBoundingClientRect());
    } else {
      box = inkBox(part, laid);
    }
    if (acrossSlot(box) && box.top < bottom && box.bottom > top) {
      return below;
    }
  }
  return {
    place: 'date',
    inline,
    block: Math.max(0, Math.floor(targetTop - cell.top)),
    rise: Math.ceil(dateBox.bottom - bottom),
    parts,
  };
}
