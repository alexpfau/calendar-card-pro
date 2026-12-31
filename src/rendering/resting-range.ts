/**
 * The scroll range of the events area as it is once the hours rest. While Month opens a day the Day's
 * hours rise into place under a transform, and a transform that moves them down adds the way they
 * still have to go to the area's `scrollHeight`, which the browser takes back as they settle. Anything
 * decided from the range at a draw (where the hours open, whether the head is pinned, whether the
 * area is a tab stop, where it fades) reads it here, so the rise decides nothing it would undo.
 */

const HOURS = '.grid-day-body:not([aria-hidden])';

/**
 * How far a transform has moved the hours off their place in the area. Their place is where they
 * come to rest: read with the rise in it, it scrolls the area by the rise, which the hours then fall
 * short of once they settle.
 */
export function movedBy(body: HTMLElement, area: HTMLElement): number {
  let moved = 0;
  for (let at: HTMLElement | null = body; at && at !== area; at = at.parentElement) {
    const transform = getComputedStyle(at).transform;
    if (!transform || transform === 'none') continue;
    const values = /^matrix(3d)?\((.*)\)$/.exec(transform);
    const y = values && Number(values[2].split(',')[values[1] ? 13 : 5]);
    if (y) moved += y;
  }
  return moved;
}

/** How far the hours in an area are moved down from where they rest; 0 where it holds none. */
function risingIn(area: HTMLElement): number {
  const body = area.querySelector<HTMLElement>(HOURS);
  return body ? Math.max(0, movedBy(body, area)) : 0;
}

/**
 * How far a whole-pixel `scrollHeight` can stand past a rise that is not one: the browser rounds the
 * risen content's height, so a 400 px day risen 20.6 px reads 421.
 */
const RISE_TOLERANCE_PX = 1;

/**
 * The area's `scrollHeight` once the hours rest, less {@link RISE_TOLERANCE_PX} while they rise: 421
 * less 20.6 is 400.4, which would be taken for overflow in a 400 px area.
 *
 * @param moved - What {@link movedBy} read for its hours, where the caller has read it already
 */
export function restingHeight(area: HTMLElement, moved = risingIn(area)): number {
  const rise = Math.max(0, moved);
  return rise ? Math.max(0, area.scrollHeight - rise - RISE_TOLERANCE_PX) : area.scrollHeight;
}

/**
 * How far the area scrolls once the hours rest.
 *
 * @param moved - What {@link movedBy} read for its hours, where the caller has read it already
 */
export function restingMost(area: HTMLElement, moved = risingIn(area)): number {
  return Math.max(0, restingHeight(area, moved) - area.clientHeight);
}
