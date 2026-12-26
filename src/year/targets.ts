/**
 * Where a press on a mark of the Planner lands: at least as large as a finger needs, and never on
 * what a neighbor of it or a trip under it has. A mark is drawn smaller than that, so its press takes
 * the empty room around it: on either side alike and under it, and over it only what is still missing.
 */

/** A box in a month, in pixels from the start of the 1st and from the month's top. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What a finger needs, whatever the text's size. */
export const FINGER = 24;

/**
 * Where a stretch grown to what a finger needs begins and ends, within its limits: `before` of what
 * it takes is ahead of it, where both sides have the room.
 */
function grow(
  from: number,
  size: number,
  before: number,
  least: number,
  most: number,
): [number, number] {
  if (size >= FINGER) return [from, from + size];
  const start = Math.max(least, Math.min(from + (size - FINGER) * before, most - FINGER));
  return [Math.min(from, start), Math.max(from + size, Math.min(most, start + FINGER))];
}

const until = ({ x, width }: Box) => x + width;

/**
 * Where a press on each mark lands.
 *
 * @param marks - The marks of a month, in the order of their days, their titles included
 * @param beside - What stands on their line and is pressed itself, as they are
 * @param below - What stands under them
 * @param width - The month's width
 * @param bottom - Where it ends
 * @returns A box for each mark, none over another, none over what is beside or below
 */
export function markTargets(
  marks: ReadonlyArray<Box>,
  beside: ReadonlyArray<Box>,
  below: ReadonlyArray<Box>,
  width: number,
  bottom: number,
): Box[] {
  const line = [...marks, ...beside];
  return marks.map((mark) => {
    // Two that are both too small share the room between them; one that isn't leaves all of it.
    const shared = (gap: number, other: Box) => (other.width < FINGER ? gap / 2 : gap);
    let [least, most] = [0, width];
    for (const other of line) {
      if (other === mark) continue;
      if (other.x < mark.x) least = Math.max(least, mark.x - shared(mark.x - until(other), other));
      else most = Math.min(most, until(mark) + shared(other.x - until(mark), other));
    }
    const [left, right] = grow(mark.x, mark.width, 1 / 2, least, most);
    const under = below.filter((other) => other.x < right && until(other) > left);
    // Down first: over it are the day's name and its icons, a press on which is one on the day.
    const [top, foot] = grow(
      mark.y,
      mark.height,
      0,
      0,
      Math.min(bottom, ...under.map(({ y }) => y)),
    );
    return { x: left, y: top, width: right - left, height: foot - top };
  });
}
