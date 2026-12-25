/**
 * Lets go of what a search picked once the user does something else before it is shown: a press, a
 * key, or focus moved out of the card. What a pick opens or focuses must never take the place of
 * what the user has since turned to. A press that waits for the dialogs' file is let go the same way.
 *
 * Focus moving inside the card, or to nothing, is not the user's: a press or a key says so itself,
 * and what is left is Home Assistant giving focus back to the magnifier, or the card's own.
 *
 * Watched from the pick on, not from the search panel's end: with motion reduced the panel is gone
 * before it hands the pick over.
 *
 * @param card - The card
 * @param letGo - Called once, at the first such thing
 * @returns Stops watching
 */
export function watchPick(card: HTMLElement, letGo: () => void): () => void {
  const events = ['pointerdown', 'keydown', 'focusin'] as const;
  const stop = () => {
    for (const type of events) window.removeEventListener(type, heard, true);
  };
  const heard = (ev: Event) => {
    const path = ev.composedPath();
    if (ev.type === 'focusin' && (path[0] === document.body || path.includes(card))) return;
    // The Enter that picked, still held.
    if (ev instanceof KeyboardEvent && ev.repeat) return;
    stop();
    letGo();
  };
  for (const type of events) window.addEventListener(type, heard, true);
  return stop;
}
