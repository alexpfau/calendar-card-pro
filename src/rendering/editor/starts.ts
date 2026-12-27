/**
 * What the card opens in where it is wide and where it is narrow, and what its switcher offers there:
 * each read off the configuration the card itself opens with at that width (`resolve.ts` ›
 * `narrowStart`), so that every line of the editor saying so says what the card then does.
 *
 * DOM-free.
 */

import type { SwitcherChoice } from './chips';
import { fullSizeStartsOnTodos, fullSizeSummary } from './full-size';
import { type ModePage, opensIn, unnamedNarrowMode } from './layout-lines';
import { asNarrow } from './quick-setup';
import { startingLayout } from './routing';
import { todoOnly, todoSetupOf } from './todos';
import { dayTapShown } from './value';
import { switcherLayout } from './workspace';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import type { Place } from '../../config/v8/layouts';
import { memoizeLast } from '../../utils/helpers';

/** Where a card opens: a layout and its mode, or To-dos, which has none. */
export interface StartsIn {
  readonly entry: SwitcherChoice;
  readonly place?: Place;
  /**
   * Whether that is Year's Planner only for the wider of the cards it is for, the others opening in Dates:
   * where cards are called narrow from more than Year's own line on, and no mode is named for them.
   */
  readonly orDates?: boolean;
}

/** One of the two starts, with what the switcher offers beside it. */
export interface CardStart extends StartsIn {
  /** What the switcher holds there, by the editor's names; nothing where none is on. */
  readonly offered: ReadonlyArray<SwitcherChoice>;
  /** What full size opens in from there: To-dos where this start is on it and full size offers it. */
  readonly full: StartsIn;
}

/** Both starts. */
export interface CardStarts {
  readonly wide: CardStart;
  /** A narrow card's, where the YAML gives it one, the same as the wide card's among them. */
  readonly narrow?: CardStart;
  /** Whether that one opens in something else, or in another mode of the same layout. */
  readonly differs: boolean;
}

/** The layout a start names, in the YAML's word; To-dos is none. */
export const layoutOf = (entry: SwitcherChoice): ModePage | undefined =>
  entry === 'todos' ? undefined : entry === 'grid' ? 'time_grid' : entry;

/**
 * What a card opens in and offers, whatever `narrow:` says.
 *
 * @param raw - The configuration in the editor's working form
 * @param card - The card as written, whose layouts full size opens in the modes of
 * @returns The start
 */
function startOf(
  raw: Readonly<Record<string, unknown>>,
  card: Readonly<Record<string, unknown>> = raw,
): CardStart {
  const config = {
    ...Config.DEFAULT_CONFIG,
    ...dayTapShown(raw),
    ...raw,
  } as unknown as Types.Config;
  const entry = startingLayout(config);
  const layout = layoutOf(entry);
  const entries = Config.switcherEntries(config, todoSetupOf(config, raw));
  const { place } = fullSizeSummary(card);
  return {
    entry,
    ...(layout && { place: { layout, mode: opensIn(layout, raw) } }),
    offered: [...new Set(entries.map((each) => (each === 'todos' ? each : switcherLayout(each))))],
    // With lists alone full size is the lists too.
    full:
      fullSizeStartsOnTodos(raw) || todoOnly(config)
        ? { entry: 'todos' }
        : { entry: place.layout === 'time_grid' ? 'grid' : place.layout, place },
  };
}

/**
 * The card's two starts. Kept for the configuration last asked about.
 *
 * @param raw - The configuration as stored, in the editor's working form
 * @returns Both, a card with lists alone having but one
 */
export const cardStarts = memoizeLast((raw: Record<string, unknown>): CardStarts => {
  const wide = startOf(raw);
  const own = asNarrow(raw);
  if (own === raw || todoOnly(own as unknown as Types.Config)) return { wide, differs: false };
  const start = startOf(own, raw);
  const isNamed = (raw.narrow as { mode?: unknown } | undefined)?.mode === start.place?.mode;
  const mode = start.place && !isNamed && unnamedNarrowMode(raw, start.place.mode);
  const narrow: CardStart = mode
    ? { ...start, place: { ...start.place!, mode }, orDates: mode === 'planner' }
    : start;
  const differs =
    narrow.entry !== wide.entry ||
    narrow.place?.mode !== wide.place?.mode ||
    narrow.orDates === true;
  return { wide, narrow, differs };
});

/** Whether a switcher holding these is drawn: one entry is nothing to switch to. */
export const isDrawn = (offered: ReadonlyArray<SwitcherChoice>): boolean => offered.length > 1;
