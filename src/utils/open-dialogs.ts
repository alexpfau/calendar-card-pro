/**
 * The dialogs open on this page above a card that returns to its start, by the card that opened each.
 *
 * Home Assistant makes a dialog's element, so a card never holds the one it asked for. Each says so
 * itself as it opens (`rendering/popover-shell.ts`), for the card's return to its start to know what
 * is still open above it (`rendering/idle-return-controller.ts`).
 */

/** An open dialog. */
export interface OpenDialog {
  /** Its element, outside the card. */
  readonly element: HTMLElement;
  /** The card that opened it. */
  readonly opener: Element | undefined;
  /** Whether it still is, and not on its way out. */
  isOpen(): boolean;
  /** Closes it as a press beside it does; false where it stays, as during a save. */
  close(): boolean;
  /** Whether it holds something somebody typed. */
  holdsInput(): boolean;
}

const dialogs = new Set<OpenDialog>();

/**
 * Notes a dialog that has opened.
 *
 * @param dialog - The dialog
 * @returns Forgets it, once it has closed or left the page
 */
export function noteDialog(dialog: OpenDialog): () => void {
  dialogs.add(dialog);
  return () => void dialogs.delete(dialog);
}

/**
 * Whether an element is one of the dialogs noted, so that what a card in it opens has to be, too.
 *
 * @param element - What a card stands in
 * @returns True for a dialog of a card that returns to its start
 */
export const isNoted = (element: unknown): boolean =>
  [...dialogs].some((dialog) => dialog.element === element);

/**
 * The dialogs open above a card, the last opened last: those it opened, and those a card inside one
 * of them did, as the card in full size opens an event's details.
 *
 * @param card - The card
 * @param wasCard - Whether an element that has left the page was the same card: Home Assistant makes
 *   a dashboard's cards anew once it is connected again, under a dialog that stays open
 * @returns The dialogs
 */
export function dialogsAbove(
  card: Element,
  wasCard: (element: Element) => boolean = () => false,
): OpenDialog[] {
  const above: OpenDialog[] = [];
  for (const one of dialogs) {
    if (!one.element.isConnected || !one.isOpen()) continue;
    const { opener } = one;
    const root = opener?.getRootNode();
    const inside = root instanceof ShadowRoot && above.some(({ element }) => element === root.host);
    const own = opener === card || (opener && !opener.isConnected && wasCard(opener));
    if (own || inside) above.push(one);
  }
  return above;
}
