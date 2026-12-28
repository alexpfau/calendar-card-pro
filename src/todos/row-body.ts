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

/** Whether the pointer's press under way began or ended on a link in a row's notes. */
let onLink = false;

/** Whether an event happened on a link. */
const isOnLink = (ev: Event): boolean => !!(ev.target as Element | null)?.closest?.('a');

/**
 * Notes where a press on a row's body begins, for the click it ends in (`isRowsClick`).
 *
 * @param ev - The pointer coming down in the body
 */
export function beginPress(ev: PointerEvent): void {
  onLink = isOnLink(ev);
}

/**
 * Notes where that press ends.
 *
 * @param ev - The pointer let go in the body
 */
export function endPress(ev: PointerEvent): void {
  onLink ||= isOnLink(ev);
}

/**
 * Whether a click in a row's body is the row's. One whose press began or ended on a link never is:
 * where it slid off the link or onto it, the browser follows none and clicks what holds both ends,
 * which is the row's body. A key's click had no press.
 *
 * @param ev - The click
 * @returns Whether it opens the row
 */
export function isRowsClick(ev: MouseEvent): boolean {
  const slid = onLink && ev.detail !== 0;
  onLink = false;
  return !slid && bodyAt(ev.target) !== null;
}

/** A link in a row's notes, by its address and which of the row's links to it it is. */
export interface HeldLink {
  readonly href: string;
  readonly nth: number;
}

/** A row's links to an address, in order. */
const linksTo = (row: Element, href: string): HTMLElement[] =>
  [...row.querySelectorAll<HTMLElement>('.todo-notes a')].filter(
    (link) => link.getAttribute('href') === href,
  );

/**
 * The link in a row's notes that holds focus.
 *
 * @param active - What holds focus
 * @returns The link, or undefined where none does
 */
export function heldLink(active: Element | null): HeldLink | undefined {
  const row = active?.closest('.todo-notes') && active.closest('[data-key]');
  const href = active?.getAttribute('href');
  if (!row || !href) return undefined;
  return { href, nth: linksTo(row, href).indexOf(active as HTMLElement) };
}

/**
 * Where a link's focus goes once its row is drawn anew: to the same address, the same one of
 * several to it where that is still there, else to the row's button.
 *
 * @param row - The row as drawn now
 * @param link - The link that held focus
 * @returns What takes it
 */
export function linkAgain(row: Element, link: HeldLink): HTMLElement | null {
  const same = linksTo(row, link.href);
  return same[Math.min(link.nth, same.length - 1)] ?? row.querySelector<HTMLElement>(ROW_BUTTON);
}
