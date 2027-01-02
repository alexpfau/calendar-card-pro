/**
 * What a card draws once its first picture is on the screen, so nobody waits for what is out of view.
 */

/** How long after its first frame a card draws the rest, in milliseconds. */
const REST_FOLLOWS = 30;

/** The same where a browser draws no frame, as in a tab behind another one. */
const NO_FRAME = 250;

/** Runs something later, and says how to have it left undone. */
export type Wait = (then: () => void) => () => void;

/** Once what runs now is over. */
export const afterTask: Wait = (then) => {
  const timer = setTimeout(then, 0);
  return () => clearTimeout(timer);
};

/** One wait and then another. */
export const inTurn =
  (first: Wait, next: Wait): Wait =>
  (then) => {
    let cancel = first(() => (cancel = next(then)));
    return () => cancel();
  };

/**
 * Does something once, when what was just drawn is on the screen.
 *
 * @param then - What
 * @returns Has it left undone
 */
export function afterPaint(then: () => void): () => void {
  // A page held up for longer than that has both, this one first: the frame would run it once more, which
  // whoever asked could call off no longer.
  let timer = setTimeout(() => {
    cancelAnimationFrame(frame);
    then();
  }, NO_FRAME);
  const frame = requestAnimationFrame(() => {
    clearTimeout(timer);
    timer = setTimeout(then, REST_FOLLOWS);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
