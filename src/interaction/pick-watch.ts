/**
 * Lets go of what a search picked once the user does something else before it is shown: a press, a
 * key, or focus moved out of the card. What a pick opens or focuses must never take the place of
 * what the user has since turned to.
 *
 * Focus moving inside the card is not the user's: a press or a key says so itself, and what is left
 * is Home Assistant giving focus back to the magnifier, or the card's own.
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
    if (ev.type === 'focusin' && ev.composedPath().includes(card)) return;
    stop();
    letGo();
  };
  for (const type of events) window.addEventListener(type, heard, true);
  return stop;
}
