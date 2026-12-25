/**
 * Edits in one mode of a layout: `month.weeks.event_gap` rather than `month.event_gap`.
 *
 * Every write of the editor's reads and changes the block of a view (`routing.ts`, `reset.ts`). Here
 * such a write runs on the editor's state as that mode sees it (`layout-lines.ts` › `seenIn`): the
 * block holds the mode's own lines, and what it doesn't have it takes from its layout or the card. So
 * a mode needs no rule of its own for a field, and nothing on the layout's page moves.
 *
 * DOM-free.
 */

import { lineBlocks, pageViewOf, seenIn, seenOut, writesForAll } from './layout-lines';
import { storedBlock } from './value';
import type { WriteState } from './write-frames';
import { DEFAULT_CONFIG } from '../../config/config';
import { LINE_DEFAULT_KEYS, rootDefaults } from '../../config/day-line';
import type * as Types from '../../config/types';
import { LAYOUT_NAMES, OLD_BLOCKS, type Place, modesOf } from '../../config/v8/layouts';

/** Every mode a page of the editor can edit by itself: those a view with a block of its own draws. */
export const MODES_TO_EDIT: ReadonlyArray<Place> = LAYOUT_NAMES.flatMap((layout) =>
  modesOf(layout)
    .map((mode): Place => ({ layout, mode }))
    .filter((place) => pageViewOf(place) !== undefined),
);

/** What a mode's held text is kept under. No path of the configuration is written with a slash. */
const textKey = ({ layout, mode }: Place): string => `${layout}/${mode}/`;

/** The same text under other keys: those one prefix begins, with another in its place. */
function renamedText(
  pending: Readonly<Record<string, string>>,
  from: string,
  to: string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(pending)
      .filter(([key]) => key.startsWith(from))
      .map(([key, text]) => [to + key.slice(from.length), text]),
  );
}

type Raw = Record<string, unknown>;
const asRaw = (config: Types.Config) => config as unknown as Raw;

/**
 * What the day line brings where nothing is written for every layout, for one mode: the editor holds
 * it for the card as it opens, and List may draw the line where Summary never does.
 *
 * @param seen - The configuration seen in the mode, merged with the defaults
 * @returns The values for the whole card
 */
function lineDefaults(seen: Types.Config): Raw {
  const unwritten = LINE_DEFAULT_KEYS.filter((key) => !writesForAll(asRaw(seen), key));
  const defaults = Object.fromEntries(unwritten.map((key) => [key, asRaw(DEFAULT_CONFIG)[key]]));
  const raw = {
    ...asRaw(seen),
    ...lineBlocks(asRaw(seen)),
    ...Object.fromEntries(unwritten.map((key) => [key, null])),
  };
  return { ...defaults, ...rootDefaults(raw, { ...seen, ...defaults }) };
}

/**
 * The editor's state as the pages of one mode read it, the text held for its fields included.
 *
 * @param state - What a write reads of the editor
 * @param place - The mode
 * @returns The state to read from, or to change and hand to {@link inMode}'s way back
 */
export function stateIn<S extends Pick<WriteState, 'config' | 'pending'>>(
  state: S,
  place: Place,
): S {
  const block = `${OLD_BLOCKS[pageViewOf(place)!].key}.`;
  const seen = seenIn(state.config, place);
  return {
    ...state,
    config: { ...seen, ...lineDefaults(seen) },
    pending: {
      ...without(without(state.pending, block), textKey(place)),
      ...renamedText(state.pending, textKey(place), block),
    },
  };
}

/** Held text without what one prefix begins. */
const without = (pending: Readonly<Record<string, string>>, prefix: string) =>
  Object.fromEntries(Object.entries(pending).filter(([key]) => !key.startsWith(prefix)));

/**
 * Runs a write in one mode, and puts what it changed where the YAML has that mode's lines, by the
 * rule its view's block is saved by (`value.ts` › `storedBlock`): a line already written stays, and
 * a mode's first line for the forecast, which counts as a whole, takes the layout's others along.
 *
 * @param state - What the write reads of the editor
 * @param place - The mode
 * @param write - The write, as any page of the mode's view makes it
 * @returns The state it leaves, the layout's own page as it was
 */
export function inMode<S extends Pick<WriteState, 'config' | 'pending'>>(
  state: S,
  place: Place,
  write: (seen: S) => S,
): S {
  const view = pageViewOf(place)!;
  const { key } = OLD_BLOCKS[view];
  const text = `${key}.`;
  const seen = stateIn(state, place);
  const written = write(seen);
  const authored = asRaw(seen.config)[key];
  const own = storedBlock(written.config, view, authored);
  const card = asRaw(state.config);
  const ofCard = Object.fromEntries(LINE_DEFAULT_KEYS.map((each) => [each, card[each]]));
  return {
    ...written,
    config: seenOut({ ...written.config, ...ofCard, [key]: own }),
    pending: {
      ...without(written.pending, text),
      ...Object.fromEntries(
        Object.entries(state.pending).filter(([held]) => held.startsWith(text)),
      ),
      ...renamedText(written.pending, text, textKey(place)),
    },
  };
}
