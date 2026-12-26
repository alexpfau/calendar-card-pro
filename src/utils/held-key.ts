/**
 * A key that pressed something acts on nothing else until it is let go (backlog item 784). Enter held
 * down goes on being sent, to whatever has focus by then: the form a press opened took it as an answer
 * and closed again, and a control focus came to was pressed in turn. What it went down on keeps
 * getting it, and decides for itself.
 */

/** Ends following the key held now. */
let letGo: (() => void) | undefined;

/**
 * Follows a key from the press that sent it, for as long as it is held.
 *
 * @param ev - A keydown of the card's, or of a dialog of its own
 */
export function followKey(ev: KeyboardEvent): void {
  if (ev.repeat || (ev.key !== 'Enter' && ev.key !== ' ')) return;
  letGo?.();
  const { key } = ev;
  const on = ev.composedPath()[0];
  const held = (later: KeyboardEvent): void => {
    if (!later.repeat) {
      letGo?.();
    } else if (later.key === key && later.composedPath()[0] !== on) {
      later.preventDefault();
      later.stopImmediatePropagation();
    }
  };
  letGo = () => {
    window.removeEventListener('keydown', held, true);
    window.removeEventListener('keyup', done, true);
    window.removeEventListener('blur', done);
    letGo = undefined;
  };
  const done = letGo;
  window.addEventListener('keydown', held, true);
  window.addEventListener('keyup', done, true);
  window.addEventListener('blur', done);
}
