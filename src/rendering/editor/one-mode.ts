/**
 * Edits in one mode of a layout: `month.weeks.event_gap` rather than `month.event_gap`.
 *
 * Every write of the editor's reads and changes the block of a view (`routing.ts`, `reset.ts`). Here
 * such a write runs on the editor's state as that mode sees it (`layout-lines.ts` › `seenIn`): the
 * block holds the mode's own lines, and what it doesn't have it takes from its layout or the card. So
 * a mode needs no rule of its own for a field, and nothing on the layout's page moves.
 *
 * All of Agenda goes the same way. Two views draw its modes, so its page holds both views' blocks with
 * the lines the modes share, `agenda.event_gap`, and a change to either is one of those. So does all of
 * Grid, whose block holds what draws the mode it opens in, that mode's own lines among it.
 *
 * Year's one page goes this way for one of its modes, though no view has a block for it: the form's own
 * `year` holds that mode's lines.
 *
 * DOM-free.
 */

import {
  type Edited,
  YEAR_KEY,
  lineBlocks,
  oneMode,
  pageViewOf,
  seenIn,
  seenOut,
  viewsOf,
  writesForAll,
} from './layout-lines';
import { SEEN_TOGETHER } from './modes';
import { storedBlock, storedYear } from './value';
import type { WriteState } from './write-frames';
import { DEFAULT_CONFIG } from '../../config/config';
import { LINE_DEFAULT_KEYS, rootDefaults } from '../../config/day-line';
import type * as Types from '../../config/types';
import { LAYOUT_NAMES, OLD_BLOCKS, type Place, modesOf } from '../../config/v8/layouts';

/** Every mode a layout's topics can edit by itself: those a view with a block of its own draws. */
export const MODES_TO_EDIT: ReadonlyArray<Place> = LAYOUT_NAMES.flatMap((layout) =>
  modesOf(layout)
    .map((mode): Place => ({ layout, mode }))
    .filter((place) => pageViewOf(place) !== undefined),
);

/** The layouts whose page of all modes is seen as one, too. */
export const LAYOUTS_TO_EDIT: ReadonlyArray<Edited> = Object.values(SEEN_TOGETHER);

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

/** The block of the working form that holds a mode's lines while it is edited by itself. */
const blockKeyOf = (place: Place): string => {
  const view = pageViewOf(place);
  return view === undefined ? YEAR_KEY : OLD_BLOCKS[view].key;
};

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
 * The editor's state as the pages of one mode read it, or of a layout's modes together, the text held
 * for its fields included.
 *
 * @param state - What a write reads of the editor
 * @param edited - The mode, or the layout
 * @returns The state to read from, or to change and hand to {@link inMode}'s way back
 */
export function stateIn<S extends Pick<WriteState, 'config' | 'pending'>>(
  state: S,
  edited: Edited,
): S {
  const seen = seenIn(state.config, edited);
  const config = { ...seen, ...lineDefaults(seen) };
  const place = oneMode(edited);
  // The text held on the page of all modes is under the views' blocks, as it always was.
  if (place === undefined) return { ...state, config };
  const block = `${blockKeyOf(place)}.`;
  return {
    ...state,
    config,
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
 * @param edited - The mode, or the layout whose modes it reaches together
 * @param write - The write, as any page of the mode's view makes it
 * @returns The state it leaves, the pages it is not for as they were
 */
export function inMode<S extends Pick<WriteState, 'config' | 'pending'>>(
  state: S,
  edited: Edited,
  write: (seen: S) => S,
): S {
  const seen = stateIn(state, edited);
  const written = write(seen);
  const blocks = viewsOf(edited).map((view): [string, unknown] => {
    const { key } = OLD_BLOCKS[view];
    return [key, storedBlock(written.config, view, asRaw(seen.config)[key])];
  });
  if (edited.layout === 'year') {
    blocks.push([YEAR_KEY, storedYear(written.config, asRaw(seen.config)[YEAR_KEY])]);
  }
  const card = asRaw(state.config);
  const ofCard = Object.fromEntries(LINE_DEFAULT_KEYS.map((each) => [each, card[each]]));
  const config = seenOut({ ...written.config, ...ofCard, ...Object.fromEntries(blocks) });
  const place = oneMode(edited);
  if (place === undefined) return { ...written, config };
  const text = `${blockKeyOf(place)}.`;
  return {
    ...written,
    config,
    pending: {
      ...without(written.pending, text),
      ...Object.fromEntries(
        Object.entries(state.pending).filter(([held]) => held.startsWith(text)),
      ),
      ...renamedText(written.pending, text, textKey(place)),
    },
  };
}
