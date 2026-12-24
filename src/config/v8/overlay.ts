/**
 * The card opened full size, from a configuration in v8's shape: `config/overlay.ts`'s rule, with
 * the layouts' blocks in their new places.
 *
 * The card's own lines come first, without its size, its compact limits and its day count, at the
 * root and in every block; full size assumes Time Grid on a week; `overlay:` goes on top, option by
 * option, without its size. What full size opens in and offers is its own: the card's `view`,
 * `views` and `narrow` say nothing here, while a layout's `mode` and `modes` are the card's until
 * `overlay` sets them. So a line for a mode beats one for its layout, wherever each stands, and of
 * two for the same place full size's own wins.
 */

import { LAYOUT_NAMES, modesOf } from './layouts';
import { type Raw, isWritten } from './resolve';
import type { View } from './types';
import { isConfigBlock } from '../../utils/helpers';
import { mergeConfig } from '../config';
import {
  COMPACT_OPTIONS,
  DAY_COUNT_OPTIONS,
  SIZE_OPTIONS,
  overlayConfig as composeRoot,
} from '../overlay';

/** What full size never takes of the card's own display options. */
export const NOT_FROM_THE_CARD: ReadonlyArray<string> = [
  ...SIZE_OPTIONS,
  ...COMPACT_OPTIONS,
  ...DAY_COUNT_OPTIONS,
];

/**
 * The one display option with no value that means its default, no limit: an empty line in
 * `overlay` takes the card's line for the same place away, as it always has.
 */
export const CLEARED_BY_NULL = 'countdown_max_days';

/** What of the card's frame is the card's alone. */
const CARD_FRAME = ['views', 'narrow', 'config_version', ...LAYOUT_NAMES];

/** Every mode's block key. */
const MODE_BLOCKS: ReadonlyArray<string> = LAYOUT_NAMES.flatMap(modesOf);

/** A layout's block without some options, in it and in each of its modes' blocks. */
function strip(block: Raw, gone: (key: string, value: unknown, at: Raw) => boolean): Raw {
  return Object.fromEntries(
    Object.entries(block)
      .filter(([key, value]) => !gone(key, value, block))
      .map(([key, value]) => [
        key,
        MODE_BLOCKS.includes(key) && isConfigBlock(value) ? strip(value, gone) : value,
      ]),
  );
}

/**
 * The configuration full size draws, in v8's shape.
 *
 * @param config - The card's, in v8's shape
 * @returns The composed one
 */
export function composeFullSize(config: Raw): Record<string, unknown> {
  const own = isConfigBlock(config.overlay) ? config.overlay : {};
  const root = (from: Raw) =>
    Object.fromEntries(Object.entries(from).filter(([key]) => !CARD_FRAME.includes(key)));
  const composed = composeRoot({ ...root(config), overlay: root(own) });
  const view: View | undefined = LAYOUT_NAMES.find((layout) => layout === own.view);
  composed.view = view ?? 'time_grid';
  if (isConfigBlock(composed.toolbar)) {
    const toolbar = { ...composed.toolbar };
    delete toolbar.view_switcher_layouts;
    composed.toolbar = toolbar;
  }
  for (const layout of LAYOUT_NAMES) {
    const [card, full] = [config[layout], own[layout]];
    const base = isConfigBlock(card) ? strip(card, (key) => NOT_FROM_THE_CARD.includes(key)) : {};
    // A line that stands for no value takes nothing from the card's.
    const says = (key: string, value: unknown, at: Raw) =>
      isConfigBlock(value) || (key === CLEARED_BY_NULL && value === null)
        ? true
        : !MODE_BLOCKS.includes(key) && isWritten(at, key);
    const mine = isConfigBlock(full)
      ? strip(full, (key, value, at) => SIZE_OPTIONS.includes(key) || !says(key, value, at))
      : {};
    if (card !== undefined || full !== undefined) composed[layout] = mergeConfig(base, mine);
  }
  if (own.views !== undefined) composed.views = own.views;
  composed.config_version = config.config_version;
  return composed;
}
