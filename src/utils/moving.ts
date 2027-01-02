/**
 * What moves something by the browser's own hand (backlog item 1168). WebKit leaves it to the page to move
 * what is or holds a CSS anchor, as the day line's rings are, and a busy page lets that stand and then jump.
 * So it goes without its anchors for as long as it moves: the line ends where it does in a browser that has
 * none, within half a pixel (`todos/styles.ts`).
 */

/** What the to-dos' stylesheet names its anchors by in place of their own names. */
const ANCHOR = '--calendar-card-moving-anchor';

/** Takes the anchors out of something about to move. */
export function dropAnchors(el: HTMLElement): void {
  if ((el.shadowRoot ?? el).querySelector('.todo-cell')) el.style.setProperty(ANCHOR, 'none');
}

/** Gives them back once it stands. */
export function giveAnchors(el: HTMLElement): void {
  if (!el.style.getPropertyValue(ANCHOR)) return;
  el.style.removeProperty(ANCHOR);
  if (!el.getAttribute('style')) el.removeAttribute('style');
}

const latest = new WeakMap<HTMLElement, Animation>();

/** Has something go without anchors for as long as a motion plays, or the one that takes over from it. */
export function movesBy(el: HTMLElement, motion: Animation): void {
  if (!motion.finished) return;
  dropAnchors(el);
  latest.set(el, motion);
  const stands = (): void => {
    if (latest.get(el) === motion) giveAnchors(el);
  };
  motion.finished.then(stands, stands);
}
