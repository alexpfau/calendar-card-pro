/**
 * The height the card has by itself (`utils/default-height.ts`), as the editor speaks of it: by the card
 * as stored and the layout it opens in, whichever page is open. DOM-free.
 */

import { asOpened, yearStops } from './layout-lines';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import { type Around, gridOptions } from '../../utils/default-height';
import { cardGridOptions, sectionRows } from '../../utils/sections';

/** What the card's height goes by. */
export interface OwnHeight {
  /** The card as it opens. */
  readonly card: Types.Config;
  readonly around: Around;
  /** The rows it has on a Sections dashboard, or undefined where it is as tall as what it shows. */
  readonly rows?: number;
  /** Whether those are its own, rather than some its author gave it there. */
  readonly byItself: boolean;
}

/**
 * Reads what the card's height goes by.
 *
 * @param raw - The working form, as stored or as a page sees it
 * @param phone - Whether the card is on a phone
 * @returns The answer
 */
export function ownHeight(raw: Readonly<Record<string, unknown>>, phone: boolean): OwnHeight {
  const card = { ...Config.DEFAULT_CONFIG, ...asOpened(raw) } as unknown as Types.Config;
  const around = { phone, yearStops: yearStops(raw) };
  const rows = sectionRows(card, cardGridOptions(card, around));
  return {
    card,
    around,
    ...(typeof rows === 'number' && { rows }),
    byItself: gridOptions(card).rows === undefined,
  };
}
