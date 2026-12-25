/**
 * The id the editor writes into a card, with the first change it makes to one that has none.
 *
 * Home Assistant tells a card nothing about which one it is, so after an edit a device can only
 * guess which card on a dashboard is the one it knew (`utils/card-pairing.ts`). The id makes that
 * sure. Undo back to where the card opened takes it out again, with everything else.
 */

import { idOf } from '../../utils/card-pairing';

/** Eight letters and digits, a letter first, so that YAML never reads it as a number. */
function mint(): string {
  const random = (from: number) => Math.floor(from + Math.random() * (36 - from)).toString(36);
  return random(10) + Array.from({ length: 7 }, () => random(0)).join('');
}

/**
 * A card with an id: its own where it has one, which a copy of a card shares with it.
 *
 * @param config - The configuration about to be written
 * @returns It, or a copy that ends in a new id
 */
export function withCardId(config: Record<string, unknown>): Record<string, unknown> {
  return idOf(config) === undefined ? { ...config, card_id: mint() } : config;
}
