/**
 * What a Grid marker gives up for its title (backlog item 1041), so that nothing it draws, or takes a
 * press with, leaves its day or its lane, and its title keeps its start.
 *
 * A title that scrolls is always fitted. One that stands still only where it needs it: a marker that
 * stays inside its box and shows a letter of its title is left as it is.
 *
 * In this order, each step keeping the ones before it: "+1" for " · +1 more", its list's label with
 * the avatar before it, that count, and its priority. The card has taken a tag and an avatar out
 * before, where the title would keep fewer than six characters (`utils/month-line-fit.ts`). Where
 * not even the ring leaves a title its room, the marker is drawn unfitted, its title still, and cut
 * at its own edge. Its name says all of it to a screen reader, whatever is drawn.
 *
 * Every width is compared in the page's pixels, so a transform on the card changes none of it. Writes
 * every marker, then reads every marker, once for each step that is still needed.
 */

/** Marks what a marker gives up, for the stylesheet. */
export const YIELDS = 'data-yields';

/** The marks, from a title with its start to a marker of its ring and its title alone. */
const STEPS = [
  'fit',
  'fit count',
  'fit count label',
  'fit count label more',
  'fit count label more priority',
] as const;
const NO_ROOM = 'count none';

/** Rounding a measurement can carry. */
const SLACK = 0.5;

const pixels = (value: string): number => Number.parseFloat(value) || 0;

/** A canvas to measure a letter on, made once; null where the browser has none. */
let canvas: CanvasRenderingContext2D | null | undefined;

/** How wide a title's first letter and "…" are in its font; about that where nothing measures it. */
function letterRoom(title: HTMLElement, style: CSSStyleDeclaration): number {
  canvas ??= document.createElement('canvas').getContext('2d');
  if (!canvas) return 1.4 * pixels(style.fontSize);
  canvas.font =
    style.font || `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const [letter = ''] = (title.textContent ?? '').trim();
  return canvas.measureText(`${letter}…`).width;
}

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
 * Whether everything a marker draws stands inside it, from padding to padding or edge to edge.
 *
 * @param marker - The marker
 * @param edges - Whether its padding may be drawn on
 */
function contains(marker: HTMLElement, edges: boolean): boolean {
  const box = marker.getBoundingClientRect();
  const style = getComputedStyle(marker);
  const scale = marker.offsetWidth > 0 ? box.width / marker.offsetWidth : 1;
  const pad = edges ? 0 : scale;
  const left = box.left + pixels(style.paddingLeft) * pad - SLACK;
  const right = box.right - pixels(style.paddingRight) * pad + SLACK;
  return [...marker.children].every((part) => {
    const at = part.getBoundingClientRect();
    return at.width === 0 || (at.left >= left && at.right <= right);
  });
}

/** Whether a fitted marker has room for what it draws at this step. */
function fits(marker: HTMLElement): boolean {
  if (marker.offsetWidth === 0) return true;
  const label = marker.querySelector<HTMLElement>(':scope > .todo-grid-label');
  return contains(marker, false) && (!label || labelShows(label));
}

/** Whether a marker needs no fitting: inside its box, with a letter of its title, or all of it. */
function stands(marker: HTMLElement): boolean {
  if (marker.offsetWidth === 0) return true;
  const title = marker.querySelector<HTMLElement>(':scope > .todo-grid-title');
  if (!title || !contains(marker, true)) return false;
  const shown = title.clientWidth + SLACK;
  return shown >= title.scrollWidth || shown >= letterRoom(title, getComputedStyle(title));
}

const still = (marker: Element): boolean =>
  (marker.getAttribute(YIELDS) ?? '').split(' ').includes('none');

/**
 * Fits every marker that needs it.
 *
 * @param layers - The days' marker layers
 * @returns Whether a title that scrolls came to stand still, or may move again
 */
export function fitMarkers(layers: readonly Element[]): boolean {
  const all = layers.flatMap((layer) => [
    ...layer.querySelectorAll<HTMLElement>('.todo-grid-marker'),
  ]);
  if (all.length === 0) return false;
  const moving = all.filter((marker) => marker.matches('.todo-grid-scrolls'));
  const was = moving.map(still);
  const plain = all.filter((marker) => !moving.includes(marker));
  for (const marker of plain) marker.removeAttribute(YIELDS);
  let left = [...moving, ...plain.filter((marker) => !stands(marker))];
  for (const step of STEPS) {
    if (left.length === 0) break;
    for (const marker of left) marker.setAttribute(YIELDS, step);
    left = left.filter((marker) => !fits(marker));
  }
  for (const marker of left) marker.setAttribute(YIELDS, NO_ROOM);
  return moving.some((marker, index) => still(marker) !== was[index]);
}
