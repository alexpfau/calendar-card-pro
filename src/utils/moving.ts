/**
 * What moves something by the browser's own hand (backlog item 1168). WebKit leaves it to the page to move
 * what is or holds a CSS anchor, as the day line's rings are, and a busy page lets that stand and then jump.
 * So it goes without its anchors for as long as it moves: the line ends where it does in a browser that has
 * none, within half a pixel (`todos/styles.ts`).
 */

/** What the to-dos' stylesheet names its anchors by in place of their own names. */
const ANCHOR = '--calendar-card-moving-anchor';

/** How many motions of something that goes without its anchors are not over. */
const running = new WeakMap<HTMLElement, number>();

/**
 * Takes the anchors out of something about to move. WebKit looks for them as the motion starts, and where the
 * last layout has them: that is to be read, or a frame shown, in between.
 *
 * @param el - What moves
 * @returns Whether there were any
 */
export function dropAnchors(el: HTMLElement): boolean {
  const holds = (el.shadowRoot ?? el).querySelector('.todo-cell') !== null;
  if (holds) el.style.setProperty(ANCHOR, 'none');
  return holds;
}

/** Gives them back once it stands. */
export function giveAnchors(el: HTMLElement): void {
  if (!el.style.getPropertyValue(ANCHOR)) return;
  el.style.removeProperty(ANCHOR);
  if (!el.getAttribute('style')) el.removeAttribute('style');
}

/**
 * Moves something without its anchors, until nothing started here moves it any longer.
 *
 * @param el - What moves
 * @param play - Starts the motion
 */
export function movesWithout(el: HTMLElement, play: () => Animation): Animation {
  if (dropAnchors(el)) void el.offsetHeight;
  const motion = play();
  const count = (by: number): number => {
    const runs = (running.get(el) ?? 0) + by;
    running.set(el, runs);
    return runs;
  };
  const stands = (): void => {
    if (count(-1) === 0) giveAnchors(el);
  };
  count(1);
  if (motion.finished) motion.finished.then(stands, stands);
  else stands();
  return motion;
}
