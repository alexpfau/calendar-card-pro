/**
 * Whether a key belongs to an input method that is composing, so a field must leave it alone.
 * Safari delivers the keydown that commits a candidate with `isComposing` already false and
 * `keyCode` 229, which is the only sign it carries.
 *
 * The same test as `Shell.isComposing` in the popovers' shell, held here because `todos.js` may
 * import nothing outside `src/todos/` at run time.
 *
 * @param ev - A keydown in a text field
 * @returns True while an input method composes, or has just committed
 */
export function isComposing(ev: KeyboardEvent): boolean {
  return ev.isComposing || ev.keyCode === 229;
}
