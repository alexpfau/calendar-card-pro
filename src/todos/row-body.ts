/**
 * A row's body, which opens its to-do: a button holding its text, or, where its notes hold a web
 * address, a box whose button lies under the text, since no link may stand in a button
 * (`row.ts` › `rowTemplate`). Either is `.todo-body`, laid out and washed alike.
 */

/** What of a row's body holds focus and is read: the body itself, or the button in it. */
export const ROW_BUTTON = ':is(button.todo-body, .todo-press)';

/**
 * The row body a press or a key is on. A link in a row's notes is the link's own: neither moves,
 * holds nor opens the row.
 *
 * @param target - Where the event happened
 * @returns The body, or null off one and on a link
 */
export function bodyAt(target: EventTarget | null): HTMLElement | null {
  const element = target as Element | null;
  if (!element?.closest || element.closest('a')) return null;
  return element.closest<HTMLElement>('.todo-body');
}
