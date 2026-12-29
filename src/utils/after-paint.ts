/**
 * What a card draws once its first picture is on the screen, so nobody waits for what is out of view.
 */

/** How long after its first frame a card draws the rest, in milliseconds. */
const REST_FOLLOWS = 30;

/** The same where a browser draws no frame, as in a tab behind another one. */
const NO_FRAME = 250;

/**
 * Does something once what was just drawn is on the screen.
 *
 * @param then - What
 * @returns Has it left undone
 */
export function afterPaint(then: () => void): () => void {
  let timer = setTimeout(then, NO_FRAME);
  const frame = requestAnimationFrame(() => {
    clearTimeout(timer);
    timer = setTimeout(then, REST_FOLLOWS);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
