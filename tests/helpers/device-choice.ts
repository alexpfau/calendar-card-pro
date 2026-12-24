/** Where a card's choices on a device stand, for a test to put some there. */
import { migrate } from '../../src/config/v8/migrate';
import { keyOf } from '../../src/utils/choice-carry';
import * as v7 from '../fixtures/v7-oracle/reader.mjs';

type Raw = Record<string, unknown>;

/** v7's name for the store of layouts and hidden chips. */
export const VIEW_CHOICE_BEFORE_V8 = 'calendar_card_pro_view_choice';

/**
 * What a card keeps its choices under.
 *
 * @param config - The configuration as Home Assistant hands it over
 * @returns The key
 */
export const choiceKey = (config: unknown): string => keyOf(migrate(config as Raw));

/**
 * Stores choices as v7.1 did, by calendar and under the YAML as written, for the card to carry over
 * on its first load.
 *
 * @param config - The configuration as Home Assistant hands it over
 * @param choice - The layout, the hidden chips and Only
 */
export function storeBeforeV8(
  config: object,
  choice: { readonly view?: string; readonly hidden?: readonly string[]; readonly only?: string },
): void {
  v7.store(v7.fingerprint(config as Raw), choice, localStorage);
}
