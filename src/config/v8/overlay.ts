/**
 * The card opened full size, from a configuration in v8's shape: `config/overlay.ts`'s rule, with
 * the layouts' blocks in their new places.
 *
 * The card's own lines come first, without its size, its compact limits and its day count, at the
 * root and in every block; full size assumes Time Grid on a week; `overlay:` goes on top, option by
 * option, without its size. What full size opens in and offers is its own: the card's `view`,
 * `views` and `narrow` say nothing here, while a layout's `mode` and `modes` are the card's until
 * `overlay` sets them. So a line for a mode beats one for its layout, wherever each stands, and of
 * two for the same place full size's own wins. Where `null` says nothing for an option
 * (`emptyMeansNothing`), one in `overlay` takes the card's line for the same place away.
 */

import { LAYOUT_NAMES, modesOf } from './layouts';
import { type Raw, emptyMeansNothing, isWritten } from './resolve';
import type { Layout, View } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { DEFAULT_CONFIG, mergeConfig } from '../config';
import {
  COMPACT_OPTIONS,
  DAY_COUNT_OPTIONS,
  SIZE_OPTIONS,
  overlayConfig as composeRoot,
} from '../overlay';

/** What full size never takes of the card's own display options. */
const NOT_FROM_THE_CARD: ReadonlyArray<string> = [
  ...SIZE_OPTIONS,
  ...COMPACT_OPTIONS,
  ...DAY_COUNT_OPTIONS,
];

/** What of the card's frame is the card's alone. */
const CARD_FRAME = ['views', 'narrow', 'config_version', 'card_id', 'idle_return', ...LAYOUT_NAMES];

/** What {@link stripLayout} takes out: a line, by its key, its value and its block. */
type Gone = (key: string, value: unknown, at: Raw) => boolean;

/**
 * A layout's block without some options, in it and in each of its modes' blocks.
 *
 * @param layout - The layout
 * @param block - Its block
 * @param gone - The options to leave out; a mode's block is never asked about
 * @returns A copy; the input is not changed
 */
export function stripLayout(layout: Layout, block: Raw, gone: Gone): Record<string, unknown> {
  const modes: ReadonlyArray<string> = modesOf(layout);
  const isMode = (key: string, value: unknown) => modes.includes(key) && isConfigBlock(value);
  const kept = (from: Raw) =>
    Object.entries(from).filter(([key, value]) => !gone(key, value, from));
  return Object.fromEntries(
    Object.entries(block).flatMap(([key, value]) =>
      isMode(key, value)
        ? [[key, Object.fromEntries(kept(value as Raw))]]
        : gone(key, value, block)
          ? []
          : [[key, value]],
    ),
  );
}

/**
 * A forecast without its empty options that no built-in value stands behind, such as a color: in
 * `overlay` they take the card's away.
 */
function withoutEmptied(weather: Raw): Raw {
  const strip = (from: Raw, shipped: unknown): Raw =>
    Object.fromEntries(
      Object.entries(from)
        .filter(
          ([key, value]) => value !== null || (isConfigBlock(shipped) && hasOwn(shipped, key)),
        )
        .map(([key, value]) => [
          key,
          isConfigBlock(value) && isConfigBlock(shipped) ? strip(value, shipped[key]) : value,
        ]),
    );
  return strip(weather, DEFAULT_CONFIG.weather);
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
  // Its lists and what they do are the opener's.
  const full = root(own);
  delete full.todos;
  const composed = composeRoot({ ...root(config), overlay: full });
  const view: View | undefined = LAYOUT_NAMES.find((layout) => layout === own.view);
  composed.view = view ?? 'time_grid';
  if (isConfigBlock(composed.toolbar)) {
    const toolbar = { ...composed.toolbar };
    delete toolbar.view_switcher_layouts;
    composed.toolbar = toolbar;
  }
  for (const layout of LAYOUT_NAMES) {
    const [card, full] = [config[layout], own[layout]];
    if (!isConfigBlock(card) && !isConfigBlock(full)) {
      const held = full === undefined ? card : full;
      if (held !== undefined) composed[layout] = held;
      continue;
    }
    const base = isConfigBlock(card)
      ? stripLayout(layout, card, (key) => NOT_FROM_THE_CARD.includes(key))
      : {};
    const clears = (key: string, value: unknown) => value === null && emptyMeansNothing(key);
    // A line that stands for no value takes nothing from the card's.
    const mine = isConfigBlock(full)
      ? stripLayout(
          layout,
          full,
          (key, value, at) =>
            SIZE_OPTIONS.includes(key) ||
            (at === full && (modesOf(layout) as string[]).includes(key)) ||
            !(isConfigBlock(value) || clears(key, value) || isWritten(at, key)),
        )
      : {};
    const merged = mergeConfig(base, mine);
    // The empty lines that took one of the card's away have done their work.
    const drawn = stripLayout(layout, merged, (key, value, at) => {
      const mode = modesOf(layout).find((each) => at === merged[each]);
      const both = [base, mine].map((from) => (mode ? from[mode] : from));
      return clears(key, value) && both.every((from) => isConfigBlock(from) && hasOwn(from, key));
    });
    for (const block of [drawn, ...modesOf(layout).map((mode) => drawn[mode])]) {
      if (isConfigBlock(block) && isConfigBlock(block.weather)) {
        block.weather = withoutEmptied(block.weather);
      }
    }
    composed[layout] = drawn;
  }
  if (own.views !== undefined) composed.views = own.views;
  if (config.config_version !== undefined) composed.config_version = config.config_version;
  return composed;
}
