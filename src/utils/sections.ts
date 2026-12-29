/**
 * Home Assistant's Sections dashboards: the rows the card asks for, and whether the dashboard has
 * given it a slot of its own to fill.
 *
 * A slot is known before anything is drawn, from the configuration and the layout Home Assistant
 * hands the card, so a card in one never measures its own height: it fills the slot. Anywhere
 * else it writes the height its configuration asks for (`CardSize.cardSizeStyle`), or the one it has
 * by itself (`utils/default-height.ts`).
 */

import { type Around, defaultHeight, gridOptions } from './default-height';
import type * as Types from '../config/types';

/** The size the card asks a Sections dashboard for, as Home Assistant's `getGridOptions` reads it. */
export interface CardGridOptions {
  readonly columns: 'full';
  readonly rows: number | 'auto';
}

/**
 * The size the card asks a Sections dashboard for: the whole width, and the rows it has by itself
 * (`defaultHeight`) while its configuration says no height, else as many as it takes.
 *
 * Read from the author's configuration, never from a layout this device picked, because Home
 * Assistant asks again only when the configuration changes, or the card says that its answer did. A
 * row count the dashboard's Layout tab writes wins over it there.
 *
 * @param config - Merged configuration, as its author wrote it
 * @param around - What it doesn't say
 * @returns The options
 */
export function cardGridOptions(config: Types.Config, around: Around): CardGridOptions {
  return { columns: 'full', rows: defaultHeight(config, around)?.rows ?? 'auto' };
}

/**
 * The rows a Sections dashboard gives the card, worked out as Home Assistant's own card wrapper
 * works them out (`hui-card`, `getGridOptions`): the card's options, overlaid key by key by the
 * configuration's (`gridOptions`). A number is a slot of that many rows; `auto` or nothing, none.
 *
 * @param config - Merged configuration, which keeps Home Assistant's own keys
 * @param asked - What the card answers the dashboard
 * @returns The rows as Home Assistant reads them
 */
export function sectionRows(config: Types.Config, asked: CardGridOptions): unknown {
  return { ...asked, ...gridOptions(config) }.rows;
}

/**
 * Whether a card stands in a section, by itself or in a stack there. Home Assistant tells the card a
 * section holds, by its `layout`, and a stack tells none of its own: the wrapper around the stack knows.
 *
 * @param card - The card, in its place
 * @returns True where it does
 */
export function standsInSection(card: Node): boolean {
  for (let at: Node | null = card; at; at = at.parentNode ?? (at as ShadowRoot).host ?? null) {
    if ((at as { layout?: unknown }).layout === 'grid') return true;
  }
  return false;
}

/**
 * Whether the card fills a slot a Sections dashboard gives it: laid out on its grid, which Home
 * Assistant says by setting `layout` to `grid`, with a number of rows.
 *
 * @param layout - The layout Home Assistant set on the card, if any
 * @param config - Merged configuration
 * @param asked - What the card answered the dashboard
 * @returns `true` when the card fills a slot rather than sizing itself
 */
export function holdsSlot(
  layout: string | undefined,
  config: Types.Config,
  asked: CardGridOptions,
): boolean {
  return layout === 'grid' && typeof sectionRows(config, asked) === 'number';
}
