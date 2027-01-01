/**
 * Has the card take a view for one still on its way in, which nothing here ever is, as no effect plays.
 *
 * @param card - The card, mounted
 * @returns Has the view come in
 */
export function holdView(card: HTMLElement): () => void {
  const { _relay: relay } = card as unknown as { _relay: { settled: Promise<void> | null } };
  let settle = () => {};
  relay.settled = new Promise((resolve) => (settle = resolve));
  return () => {
    relay.settled = null;
    settle();
  };
}
