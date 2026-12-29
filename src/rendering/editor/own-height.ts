/**
 * The height the card has by itself (`utils/default-height.ts`), as the editor speaks of it: by the card
 * as stored and the layout it opens in, whichever page is open. DOM-free.
 */

import { asOpened, reached, yearStops } from './layout-lines';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import { type Around, setsHours, withDefaultHeight } from '../../utils/default-height';
import { cardGridOptions, sectionRows } from '../../utils/sections';

/** What the card's height goes by. */
export interface OwnHeight {
  /** The card as it opens. */
  readonly card: Types.Config;
  readonly around: Around;
  /** The rows it has on a Sections dashboard, or undefined where it is as tall as what it shows. */
  readonly rows?: number;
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
  const around = { phone, yearStops: yearStops(raw), reach: reached(raw) };
  const rows = sectionRows(card, cardGridOptions(card, around));
  return { card, around, ...(typeof rows === 'number' && { rows }) };
}

/**
 * Whether Grid's hours are as tall as the card has room for while no line says how tall one is, as in any
 * height the card has: its own, a written one or rows on the dashboard. On a phone most cards grow with
 * them. The editor can't tell where the card stands, so it speaks of one that a section gives its rows.
 *
 * @param raw - The working form, as stored
 * @param phone - Whether the card is on a phone
 * @returns Whether they are
 */
export function fitsHours(raw: Readonly<Record<string, unknown>>, phone: boolean): boolean {
  const { card, around } = ownHeight(raw, phone);
  const bare = setsHours(card)
    ? ({ ...card, time_grid: { ...card.time_grid, hour_height: undefined } } as Types.Config)
    : card;
  if (typeof sectionRows(bare, cardGridOptions(bare, around)) === 'number') return true;
  const drawn = withDefaultHeight(bare, bare, { ...around, panel: false });
  return ViewConfig.resolveCardSize(drawn, 'grid').height !== 'auto';
}
