/**
 * Scrolls nobody made, which a card must not take for a reader's (backlog item 1106).
 *
 * A browser tells of a scroll a frame later. Where the place a card stands in was hidden meanwhile, as a
 * tab or a conditional card is, what scrolled has no box by then and stands at its start. The weeks beside
 * a Day List took that for a hand that went there: to the first week of their track, years ago, whose
 * months they asked for and drew, and they stayed there once the card was shown again. What is scrolled by
 * the card itself, or by a reader, has a box, and a browser puts each back where it was by itself.
 */

const heard = new WeakSet<Node>();

/**
 * Has nothing in a card hear a scroll of something without a box. In the capture phase of the card's own
 * root, so before whatever listens, in every layout.
 *
 * @param root - What the card draws in
 */
export function hearOnlyBoxes(root: Node): void {
  if (heard.has(root)) return;
  heard.add(root);
  root.addEventListener(
    'scroll',
    (ev) => {
      if (ev.target instanceof Element && ev.target.getClientRects().length === 0) {
        ev.stopImmediatePropagation();
      }
    },
    { capture: true, passive: true },
  );
}
