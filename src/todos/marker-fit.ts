/**
 * What a Grid marker gives up for a title that scrolls (backlog item 1041). Such a title keeps two
 * letters' room, which it does not shrink below, so what stands beside it has to: nothing a marker
 * draws, or takes a press with, leaves its day or its lane.
 *
 * In this order, each step keeping the ones before it: "+1" for " · +1 more", its list's label with
 * the avatar before it, that count, and its priority. The card has taken a tag and an avatar out
 * before, where the title would keep fewer than six characters (`utils/month-line-fit.ts`). Where
 * not even the ring leaves a title its room, the marker is drawn as one whose title does not scroll,
 * cut at its own edge. Its name says all of it to a screen reader, whatever is drawn.
 *
 * Every width is compared in the page's pixels, so a transform on the card changes none of it. Writes
 * every marker, then reads every marker, once for each step that is still needed.
 */

/** Marks what a marker gives up, for the stylesheet. */
export const YIELDS = 'data-yields';

/** The marks, from nothing given up to no room at all. */
const STEPS = [
  '',
  'count',
  'count label',
  'count label more',
  'count label more priority',
] as const;
const NO_ROOM = 'count none';

/** Rounding a measurement can carry. */
const SLACK = 0.5;

const pixels = (value: string): number => Number.parseFloat(value) || 0;

/**
 * Whether a list's label shows enough of itself: all of it, or two letters' room of its words,
 * which are cut at their end.
 *
 * @param label - The label, with its avatar
 */
function labelShows(label: HTMLElement): boolean {
  if (label.offsetWidth === 0 && label.scrollWidth === 0) return true;
  if (label.scrollWidth > label.clientWidth + 1) return false;
  const words = label.querySelector<HTMLElement>('.todo-label');
  if (!words) return true;
  const room = 2 * pixels(getComputedStyle(words).fontSize);
  return words.clientWidth + SLACK >= Math.min(room, words.scrollWidth);
}

/**
 * Whether everything a marker draws stands inside it.
 *
 * @param marker - The marker
 */
function holds(marker: HTMLElement): boolean {
  const box = marker.getBoundingClientRect();
  if (box.width === 0) return true;
  const style = getComputedStyle(marker);
  const scale = marker.offsetWidth > 0 ? box.width / marker.offsetWidth : 1;
  const left = box.left + pixels(style.paddingLeft) * scale - SLACK;
  const right = box.right - pixels(style.paddingRight) * scale + SLACK;
  return [...marker.children].every((part) => {
    const at = part.getBoundingClientRect();
    if (at.width > 0 && (at.left < left || at.right > right)) return false;
    return !part.matches('.todo-grid-label') || labelShows(part as HTMLElement);
  });
}

/**
 * Fits every marker whose title scrolls.
 *
 * @param layers - The days' marker layers
 */
export function fitMarkers(layers: readonly Element[]): void {
  let left = layers.flatMap((layer) => [
    ...layer.querySelectorAll<HTMLElement>('.todo-grid-scrolls'),
  ]);
  for (const step of STEPS) {
    if (left.length === 0) return;
    for (const marker of left) {
      if (step) marker.setAttribute(YIELDS, step);
      else marker.removeAttribute(YIELDS);
    }
    left = left.filter((marker) => !holds(marker));
  }
  for (const marker of left) marker.setAttribute(YIELDS, NO_ROOM);
}
