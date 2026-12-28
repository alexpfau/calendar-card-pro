/**
 * Which value wins in v8, and what a card opens in and offers.
 *
 * **The nearest one written wins**, the only place that says so: an option takes its mode's line,
 * else its layout's, else the card's. Column List, which draws List's rows, takes List's line before the
 * layout's (`ModeDef.like`). What nobody wrote takes a built-in default, nearest first
 * again: the layout's own (`DEFAULT_OVERRIDES_BY_VIEW`), what the day line brings
 * (`DayLine.rootDefaults`), the card's (`DEFAULT_CONFIG`). Month's fixed options come after all of
 * it. The built-in half and Month's stay where they are, in `view.ts` › `resolveEffectiveConfig`,
 * which `runtime.ts` hands what this finds.
 *
 * DOM-free, and it changes nothing it is given.
 */

import {
  LAYOUTS,
  LAYOUT_NAMES,
  NARROW_CARD_KEYS,
  type Place,
  VIEW_NAMES,
  isDisplayOption,
  modesOf,
} from './layouts';
import type { Layout, Mode, View } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { toValidCardHeight, toValidCardMaxHeight, toValidNumber } from '../config';
import { readProfiles } from '../profiles';
import type { TodoKind } from '../todo-config';
import { inheritsInView } from '../view';

/** Any configuration, as written. */
export type Raw = Readonly<Record<string, unknown>>;

/** Where a value was found; `like` in the block of the mode this one takes after. */
export type Written = {
  readonly value: unknown;
  readonly from: 'mode' | 'like' | 'layout' | 'card';
};

//-----------------------------------------------------------------------------
// ONE OPTION
//-----------------------------------------------------------------------------

/** The keys that say `on` or `off`, which YAML 1.1 reads as booleans where they stand bare. */
const SWITCHES: ReadonlyArray<string> = ['scroll', 'narrow_scroll'];

/**
 * An option's value with a bare `on` or `off` as the word it was meant as.
 *
 * @param key - The option
 * @param value - Its value, as YAML read it
 * @returns The word for one of the keys above, any other value as it is
 */
export function spelledOut(key: string, value: unknown): unknown {
  if (typeof value !== 'boolean' || !SWITCHES.includes(key)) return value;
  return value ? 'on' : 'off';
}

/**
 * The heights that take the card's own while unset, in a narrow month and in a compact List: one
 * that no card can be drawn at counts as unset, where any other option's resets it.
 */
const UNSET_WHEN_UNUSABLE: ReadonlyMap<string, (value: unknown) => string | undefined> = new Map([
  ['compact_card_height', toValidCardHeight],
  ['compact_card_max_height', toValidCardMaxHeight],
  [NARROW_CARD_KEYS[0], toValidCardHeight],
  [NARROW_CARD_KEYS[1], toValidCardMaxHeight],
]);

/**
 * Whether a block says something about an option. A value that makes no sense, `null` among them,
 * counts for most options: it resets the option to its default. For the few that `inheritsInView`
 * names, and the heights above, it stands for no value, and the next line out is read.
 *
 * @param block - A block, or the card
 * @param key - The option
 * @returns True where it does
 */
export function isWritten(block: unknown, key: string): block is Record<string, unknown> {
  if (!isConfigBlock(block) || !hasOwn(block, key) || inheritsInView(key, block[key])) return false;
  const usable = UNSET_WHEN_UNUSABLE.get(key);
  return usable === undefined || usable(block[key]) !== undefined;
}

/**
 * The options whose default is that nobody wrote them, which no value says: the days Columns and
 * Grid shrink to follow the toolbar then, and today's mark sits on the date where the day line is.
 */
const DEFAULT_IS_UNWRITTEN: ReadonlyArray<string> = [
  'min_days_to_show',
  'today_indicator_position',
];

/**
 * Whether an empty line (`null`) for an option says nothing, where for most it resets the option to
 * its default. In `overlay` such a line takes the card's own for the same place away.
 *
 * @param key - The option
 * @returns True where it does
 */
export function emptyMeansNothing(key: string): boolean {
  return DEFAULT_IS_UNWRITTEN.includes(key) || !isWritten({ [key]: null }, key);
}

/**
 * The line that decides an option in a mode, and where it stands: the nearest one written.
 *
 * What only one mode reads is read from its block alone. What a layout's modes share without a
 * line for the whole card, `weather` among it, stops at the layout. What a layout says for all of
 * its modes at once is read there alone. An option no layout may override is the card's.
 *
 * @param config - A configuration in v8's shape
 * @param place - The mode
 * @param key - The option
 * @returns The line, or undefined where nobody wrote one
 */
export function nearest(config: Raw, place: Place, key: string): Written | undefined {
  const { modes, shared, frame } = LAYOUTS[place.layout];
  const layout = config[place.layout];
  const found = (block: Raw, from: Written['from']): Written => ({
    value: spelledOut(key, block[key]),
    from,
  });
  if (frame.includes(key)) return isWritten(layout, key) ? found(layout, 'layout') : undefined;
  if (modes[place.mode].skips?.includes(key)) return undefined;
  const mode = isConfigBlock(layout) ? layout[place.mode] : undefined;
  const display = isDisplayOption(place, key);
  const own = modes[place.mode].own.includes(key);
  const inBlocks = display || shared.includes(key);
  if ((own || inBlocks) && isWritten(mode, key)) return found(mode, 'mode');
  const { like } = modes[place.mode];
  const alike = like && isConfigBlock(layout) ? layout[like] : undefined;
  if (inBlocks && isWritten(alike, key)) return found(alike, 'like');
  if (inBlocks && isWritten(layout, key)) return found(layout, 'layout');
  if ((display || !(own || inBlocks)) && isWritten(config, key)) return found(config, 'card');
  return undefined;
}

//-----------------------------------------------------------------------------
// WHAT OPENS & WHAT IS OFFERED
//-----------------------------------------------------------------------------

/** What a layout opens in, and what viewers can pick there. */
export interface LayoutModes {
  readonly opens: Mode;
  /** In the menu's order, `opens` among them. */
  readonly offered: ReadonlyArray<Mode>;
}

/**
 * Every mode a card can draw a layout in, whatever it offers: a Time Grid of one day is Day alone.
 *
 * @param config - A configuration in v8's shape
 * @param layout - The layout
 * @returns The modes, in the menu's order
 */
export function drawableModes(config: Raw, layout: Layout): ReadonlyArray<Mode> {
  if (layout === 'time_grid') {
    const days = nearest(config, { layout, mode: 'days' }, 'days_to_show')?.value;
    if (toValidNumber(days, 1) === 1) return ['day'];
  }
  return modesOf(layout);
}

/**
 * The modes a layout offers where nothing written says which: every one but those that have to be
 * named (`ModeDef.named`), as the mode it opens in is.
 *
 * @param layout - The layout
 * @param opens - The mode it opens in
 * @returns The modes, in the menu's order
 */
export function unwrittenModes(layout: Layout, opens: Mode): ReadonlyArray<Mode> {
  const { modes } = LAYOUTS[layout];
  return modesOf(layout).filter((each) => each === opens || !modes[each].named);
}

/**
 * A layout's modes as its block says. `modes` unwritten, or no list, offers {@link unwrittenModes};
 * one that names none leaves the layout's own `mode`. A `mode` outside the list is read as the list's
 * first. A Time Grid of one day is Day, and offers nothing else.
 *
 * @param config - A configuration in v8's shape
 * @param layout - The layout
 * @returns The modes
 */
export function layoutModes(config: Raw, layout: Layout): LayoutModes {
  const all = drawableModes(config, layout);
  if (all.length === 1) return { opens: all[0], offered: all };
  const block = config[layout];
  const { mode, modes } = isConfigBlock(block) ? block : ({} as Record<string, unknown>);
  const opens = all.find((each) => each === mode) ?? LAYOUTS[layout].opens;
  if (!Array.isArray(modes)) return { opens, offered: unwrittenModes(layout, opens) };
  const named = (modes as unknown[]).filter((each): each is Mode => all.includes(each as Mode));
  if (named.length === 0) return { opens, offered: [opens] };
  return {
    opens: named.includes(opens) ? opens : named[0],
    offered: all.filter((each) => named.includes(each)),
  };
}

/** What a card opens in, and what viewers can switch to. */
export interface Starts {
  readonly start: View;
  /** The layout itself, or the one To-dos leads back to. */
  readonly under: Layout;
  /** In the switcher's order, whether or not it is drawn, the start among them. */
  readonly offered: ReadonlyArray<View>;
  /** The same as the author ordered them, which is what To-dos leads back by. */
  readonly ordered: ReadonlyArray<View>;
}

/**
 * What a card holds, from its profiles.
 *
 * @param config - A configuration holding `profiles`
 * @returns Calendars, lists or both
 */
export function kindOf(config: Raw): TodoKind {
  const profiles = readProfiles(config.profiles);
  if (!profiles.some(({ lists }) => lists.length > 0)) return 'none';
  return profiles.some(({ calendars }) => calendars.length > 0) ? 'mixed' : 'todo-only';
}

/**
 * What a card opens in and offers. A start is always offered, whatever `views` says. To-dos leads
 * back to the first layout `views` names, or the switcher's first.
 *
 * @param config - A configuration in v8's shape; for full size, the composed one
 * @param kind - Whether it holds calendars, lists or both ({@link kindOf})
 * @returns The starts
 */
export function readStarts(config: Raw, kind: TodoKind): Starts {
  const drawable = VIEW_NAMES.filter((view) => view !== 'todos' || kind !== 'none');
  const isDrawable = (value: unknown): value is View => drawable.includes(value as View);
  const isLayout = (value: View): value is Layout => value !== 'todos';
  const views = Array.isArray(config.views)
    ? [...new Set((config.views as unknown[]).filter(isDrawable))]
    : drawable;
  const written = isDrawable(config.view) ? config.view : LAYOUT_NAMES[0];
  const under = isLayout(written) ? written : (views.find(isLayout) ?? LAYOUT_NAMES[0]);
  const start = kind === 'todo-only' ? 'todos' : written;
  const ordered = [...new Set([...views, under, start])];
  return { start, under, ordered, offered: drawable.filter((view) => ordered.includes(view)) };
}

/** Below this width a card is a narrow one, where `narrow` says nothing else. */
export const NARROW_BELOW = 600;

/**
 * The configuration a card narrower than `narrow.below` opens with: `narrow.view` in place of
 * `view`, in `narrow.mode` where that is one of the layout's. The same object where it names no
 * view.
 *
 * @param config - A configuration in v8's shape
 * @returns The configuration, and the width it is for
 */
export function narrowStart(config: Raw): { readonly config: Raw; readonly below: number } {
  const narrow = isConfigBlock(config.narrow) ? config.narrow : {};
  const below = typeof narrow.below === 'number' && narrow.below > 0 ? narrow.below : NARROW_BELOW;
  const view = VIEW_NAMES.find((each) => each === narrow.view);
  if (view === undefined) return { config, below };
  const layout = LAYOUT_NAMES.find((each) => each === view);
  const mode = layout && modesOf(layout).find((each) => each === narrow.mode);
  if (layout === undefined || mode === undefined) return { config: { ...config, view }, below };
  const block = isConfigBlock(config[layout]) ? config[layout] : {};
  // A mode a start uses is always offered.
  const modes = Array.isArray(block.modes) ? { modes: [...(block.modes as unknown[]), mode] } : {};
  return { config: { ...config, view, [layout]: { ...block, mode, ...modes } }, below };
}
