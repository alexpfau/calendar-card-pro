import { vi } from 'vitest';

/** How long a step of the clock is here, in milliseconds. */
const STEP = 100;

/**
 * Lets a view and its day give way to one another until that is over (`relay.ts`). No effect ever ends by
 * itself here, so it is by the relay's own limit, and what the card draws meanwhile waits for that.
 *
 * @param card - The card, mounted, on fake timers
 */
export async function relayEnds(card: HTMLElement): Promise<void> {
  const { _relay } = card as unknown as { readonly _relay?: { readonly runs: boolean } };
  while (_relay?.runs) await vi.advanceTimersByTimeAsync(STEP);
}
