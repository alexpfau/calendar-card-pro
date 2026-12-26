/**
 * A key that pressed something acts on nothing else until it is let go (backlog item 784). Enter held
 * down goes on being sent, to whatever has focus by then: the form a press opened took it as an answer
 * and closed again, and a control focus came to was pressed in turn. What it went down on keeps
 * getting it, and decides for itself.
 */

/** What ends following each key held now, by the key: both can be. */
const following = new Map<string, () => void>();

/**
 * Follows a key from the press that sent it, for as long as it is held: until its own release, a fresh
 * press of it where that was missed, or the window losing the keyboard. Any other key let go or pressed
 * meanwhile, Shift above all, changes nothing.
 *
 * @param ev - A keydown of the card's, or of a dialog of its own
 */
export function followKey(ev: KeyboardEvent): void {
  const { key } = ev;
  if (ev.repeat || (key !== 'Enter' && key !== ' ')) return;
  following.get(key)?.();
  const on = ev.composedPath()[0];
  const down = (later: KeyboardEvent): void => {
    if (later.key !== key) return;
    if (!later.repeat) {
      letGo();
    } else if (later.composedPath()[0] !== on) {
      later.preventDefault();
      later.stopImmediatePropagation();
    }
  };
  const up = (later: KeyboardEvent): void => {
    if (later.key === key) letGo();
  };
  const letGo = (): void => {
    window.removeEventListener('keydown', down, true);
    window.removeEventListener('keyup', up, true);
    window.removeEventListener('blur', letGo);
    following.delete(key);
  };
  following.set(key, letGo);
  window.addEventListener('keydown', down, true);
  window.addEventListener('keyup', up, true);
  window.addEventListener('blur', letGo);
}
