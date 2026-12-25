/**
 * Whether what a row draws fits on one line of it, read as the browser laid it out.
 */

/** A box, as far as a row's fit needs it. */
interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Where an element is laid out in a row, in the row's own pixels: what a transform around both of
 * them does to what is drawn leaves this alone.
 *
 * @param element - An element in the row
 * @param row - The row
 * @returns Its box, from the row's corner
 */
function laidBox(element: HTMLElement, row: HTMLElement): Box {
  let left = 0;
  let top = 0;
  let at: Element | null = element;
  while (at instanceof HTMLElement && at !== row && row.contains(at)) {
    left += at.offsetLeft;
    top += at.offsetTop;
    at = at.offsetParent;
  }
  if (at !== row) {
    left -= row.offsetLeft;
    top -= row.offsetTop;
  }
  return { left, top, right: left + element.offsetWidth, bottom: top + element.offsetHeight };
}

/**
 * Whether a row's controls wrap onto a second line or reach past its edge.
 *
 * A card at full size is first read while its window grows from a tenth of its size, and WebKit
 * moves that animation on between two readings in one task. The row's box and its controls' then
 * come from different moments, and a row with room for all of them seems to have too little. So a
 * row drawn at another size than it was laid out at is read as laid out. Those numbers are whole
 * pixels, each rounded on its own, so they are given a pixel more.
 *
 * @param row - The row
 * @param controls - What is in it
 * @returns True where they don't fit; false where they do, or nothing is laid out yet
 */
export function overflowsLine(row: HTMLElement, controls: Iterable<HTMLElement>): boolean {
  const drawn = row.getBoundingClientRect();
  if (drawn.width === 0) return false;
  const scaled = row.offsetWidth > 0 && Math.abs(drawn.width - row.offsetWidth) >= 1;
  const edge: Pick<Box, 'left' | 'right'> = scaled ? { left: 0, right: row.offsetWidth } : drawn;
  const give = scaled ? 1.5 : 0.5;
  const boxes = [...controls]
    .map((control): Box => (scaled ? laidBox(control, row) : control.getBoundingClientRect()))
    .filter((box) => box.right > box.left && box.bottom > box.top);
  if (boxes.length === 0) return false;

  const firstLineEnds = Math.min(...boxes.map((box) => box.bottom));
  return boxes.some(
    (box) =>
      box.right > edge.right + give || box.left < edge.left - give || box.top > firstLineEnds - 0.5,
  );
}
